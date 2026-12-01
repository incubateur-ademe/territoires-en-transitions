import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import {
  getAnonUser,
  getAuthUser,
  getDisposableTestApp,
  getServiceRoleUser,
  getTestDatabase,
  getTestRouter,
  YOLO_DODO,
} from '@tet/backend/test';
import { addTestUserWithIdIfAbsent } from '@tet/backend/users/users/users.test-fixture';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { LlmRepository } from '@tet/backend/utils/llm/repositories/llm.repository';
import { eq, sql } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { TrpcRouter } from '../../../utils/trpc/trpc.router';
import { setupPlanPropose as setupPlanProposeFixture } from './apply-restructuration/restructuration.test-fixture';
import { ListRestructurationCandidatesRepository } from './list-restructuration-candidates.repository';
import { planRestructurationTable } from './models/plan-restructuration.table';
import { PlanRestructurationRepository } from './plan-restructuration.repository';
import { ProposeRestructurationWorker } from './propose-restructuration/propose-restructuration.worker';
import { RESTRUCTURE_PLAN_ACTOR_ID } from './restructure-plan.constants';
import { PLAN_RESTRUCTURATION_QUEUE_NAME } from './restructure-plan.queue';

/** Lancer une restructuration n'appelle jamais le modèle. */
class ForbiddenLlmRepository extends LlmRepository {
  readonly maxConcurrentCalls = 1;
  readonly maxInputTokensPerMinute = null;
  readonly maxRequestsPerMinute = null;
  readonly capabilities = { ocr: false, strategy: 'whole-document' as const };

  maxInputTokensFor(): number {
    return 60_000;
  }

  modelFor(): string {
    return 'interdit';
  }

  async complete(): Promise<never> {
    throw new Error('Le routeur de lancement ne doit pas appeler le modèle');
  }
}

describe(
  'Routeur de lancement des restructurations',
  { timeout: 60_000 },
  () => {
    let app: INestApplication;
    let db: DatabaseService;
    let router: TrpcRouter;
    let restructurations: PlanRestructurationRepository;
    let lignesEcritesExists: boolean;
    const queueJobs: { name: string; data: unknown; opts: unknown }[] = [];
    let failNextQueueAdd = false;
    /** Joué juste avant l'échec de `queue.add` : simule ce qui se passe pendant l'attente de Redis. */
    let beforeQueueAddFailure: (() => Promise<void>) | null = null;
    /** Fournisseur vu par la garde ; aucun modèle n'est appelé dans ce spec. */
    let llmProvider: 'albert' | 'gemini' = 'albert';
    /** Plans créés par ce spec : la base locale contient les plans repris réels. */
    const ownPlanIds = new Set<number>();

    const asServiceRole = () =>
      router.createCaller({ user: getServiceRoleUser() }).plans.plans
        .restructurePlan;

    beforeAll(async () => {
      app = await getDisposableTestApp({
        overrides: (moduleBuilder) => {
          moduleBuilder
            .overrideProvider(ProposeRestructurationWorker)
            .useValue({ onModuleInit: () => undefined });
          // File factice : aucun worker ne tourne, rien n'atteint le modèle.
          moduleBuilder
            .overrideProvider(getQueueToken(PLAN_RESTRUCTURATION_QUEUE_NAME))
            .useValue({
              add: async (name: string, data: unknown, opts: unknown) => {
                if (failNextQueueAdd) {
                  failNextQueueAdd = false;
                  const before = beforeQueueAddFailure;
                  beforeQueueAddFailure = null;
                  await before?.();
                  throw new Error('Redis injoignable');
                }
                queueJobs.push({ name, data, opts });
                return { id: 'fake-job' };
              },
            });
          // Sans planIds, le produit prend les plans repris de toute la base :
          // le test ne garde que les siens, il n'écrit aucune ligne pour les autres.
          moduleBuilder
            .overrideProvider(ListRestructurationCandidatesRepository)
            .useFactory({
              factory: (databaseService: DatabaseService) => {
                class OwnPlansOnly extends ListRestructurationCandidatesRepository {
                  override async listNew(limit: number) {
                    const all = await super.listNew(1000);
                    return all
                      .filter(({ planId }) => ownPlanIds.has(planId))
                      .slice(0, limit);
                  }
                }
                return new OwnPlansOnly(databaseService);
              },
              inject: [DatabaseService],
            });
          moduleBuilder
            .overrideProvider(LlmService)
            .useValue(new LlmService(new ForbiddenLlmRepository()));
        },
      });
      db = await getTestDatabase(app);
      router = await getTestRouter(app);
      restructurations = app.get(PlanRestructurationRepository);

      const configuration = app.get(ConfigurationService);
      const readConfiguration = configuration.get.bind(configuration);
      vi.spyOn(configuration, 'get').mockImplementation((key) =>
        key === 'LLM_PROVIDER' ? llmProvider : readConfiguration(key)
      );

      await addTestUserWithIdIfAbsent(db, {
        id: RESTRUCTURE_PLAN_ACTOR_ID,
        email: 'system@territoires-en-transitions.fr',
      });
      const { rows } = await db.db.execute<{ exists: boolean }>(
        sql`select to_regclass('reprise_tec.lignes_ecrites') is not null as exists`
      );
      lignesEcritesExists = rows[0].exists;
    });

    afterAll(async () => {
      await app?.close();
    });

    const setupPlanRepris = async ({
      source = 'reprise_tec',
      withDemarche = true,
    }: { source?: 'reprise_tec' | null; withDemarche?: boolean } = {}) => {
      const { collectivite, cleanup } = await addTestCollectivite(db);
      onTestFinished(cleanup);
      const [plan] = await db.db
        .insert(axeTable)
        .values({
          nom: 'Plan de test',
          collectiviteId: collectivite.id,
          source,
        })
        .returning({ id: axeTable.id });
      onTestFinished(async () => {
        await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
      });
      let demarcheId: number | null = null;
      if (withDemarche) {
        const [demarche] = await db.db
          .insert(demarcheTable)
          .values({
            collectiviteId: collectivite.id,
            type: 'pcaet',
            titre: 'PCAET repris',
          })
          .returning({ id: demarcheTable.id });
        demarcheId = demarche.id;
        onTestFinished(async () => {
          await db.db
            .delete(demarcheTable)
            .where(eq(demarcheTable.id, demarche.id));
        });
        await db.db
          .insert(demarchePlanActionTable)
          .values({ demarcheId, planActionId: plan.id });
      }
      ownPlanIds.add(plan.id);
      return { planId: plan.id, demarcheId, collectiviteId: collectivite.id };
    };

    const readRow = async (planId: number) => {
      const [row] = await db.db
        .select()
        .from(planRestructurationTable)
        .where(eq(planRestructurationTable.planId, planId));
      return row;
    };

    test('refuse tout appelant qui n’est pas service role', async () => {
      const callers = [
        router.createCaller({ user: null }),
        router.createCaller({ user: getAnonUser() }),
        router.createCaller({ user: await getAuthUser(YOLO_DODO) }),
      ];
      for (const caller of callers) {
        const { restructurePlan } = caller.plans.plans;
        const calls = [
          restructurePlan.enqueue({}),
          restructurePlan.applyProposed({}),
          restructurePlan.revert({ planId: 1 }),
          restructurePlan.list({}),
        ];
        for (const call of calls) {
          await expect(call).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
        }
      }
      expect(queueJobs).toHaveLength(0);
    });

    test('sans planIds, prend les plans repris sans ligne, dans l’ordre, limit au plus', async () => {
      const premier = await setupPlanRepris();
      const deuxieme = await setupPlanRepris();
      const troisieme = await setupPlanRepris();

      {
        queueJobs.length = 0;
        const first = await asServiceRole().enqueue({ limit: 2 });
        expect(first).toEqual({
          enqueued: [premier.planId, deuxieme.planId],
          skipped: [],
          echecs: [],
        });
        expect(await readRow(premier.planId)).toMatchObject({
          status: 'en_file',
          demarcheId: premier.demarcheId,
          collectiviteId: premier.collectiviteId,
        });
        expect(await readRow(deuxieme.planId)).toMatchObject({
          status: 'en_file',
        });
        expect(await readRow(troisieme.planId)).toBeUndefined();
        expect(queueJobs.map(({ data }) => data)).toEqual([
          {
            planId: premier.planId,
            autoApply: false,
            enqueuedAt: (await readRow(premier.planId)).createdAt,
          },
          {
            planId: deuxieme.planId,
            autoApply: false,
            enqueuedAt: expect.any(String),
          },
        ]);
        expect(queueJobs[0].name).toBe('propose-restructuration');

        const second = await asServiceRole().enqueue({
          limit: 2,
          autoApply: true,
        });
        expect(second.enqueued).toEqual([troisieme.planId]);
        expect(queueJobs).toHaveLength(3);
        expect(queueJobs[2].data).toEqual({
          planId: troisieme.planId,
          autoApply: true,
          enqueuedAt: expect.any(String),
        });
      }
    });

    test('avec planIds, écarte ce qui n’est pas un plan repris rattaché ou déjà figé', async () => {
      const repris = await setupPlanRepris();
      const horsReprise = await setupPlanRepris({ source: null });
      const sansDemarche = await setupPlanRepris({ withDemarche: false });
      const fige = await setupPlanRepris();
      await restructurations.enqueue(fige);
      await db.db
        .update(planRestructurationTable)
        .set({ status: 'appliquee' })
        .where(eq(planRestructurationTable.planId, fige.planId));

      queueJobs.length = 0;
      const result = await asServiceRole().enqueue({
        planIds: [
          repris.planId,
          horsReprise.planId,
          sansDemarche.planId,
          fige.planId,
          -1,
        ],
      });

      expect(result.enqueued).toEqual([repris.planId]);
      expect(result.skipped.sort()).toEqual(
        [horsReprise.planId, sansDemarche.planId, fige.planId, -1].sort()
      );
      expect(await readRow(horsReprise.planId)).toBeUndefined();
      expect(await readRow(sansDemarche.planId)).toBeUndefined();
      expect((await readRow(fige.planId)).status).toBe('appliquee');
      expect(queueJobs).toHaveLength(1);
    });

    test('applique, liste sans le détail, puis annule ; une annulation sans application est refusée', async () => {
      const { planId } = await setupPlanProposeFixture({
        db,
        restructurations,
        lignesEcritesExists,
      });
      const serviceRole = asServiceRole();

      await expect(serviceRole.revert({ planId })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      await expect(
        serviceRole.revert({ planId: 2_147_483_000 })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      const applied = await serviceRole.applyProposed({ planIds: [planId] });
      expect(applied).toEqual({
        appliquees: [planId],
        ecartees: [],
        skipped: [],
        echecs: [],
      });

      const listed = await serviceRole.list({ status: 'appliquee' });
      const row = listed.find((item) => item.planId === planId);
      expect(row).toBeDefined();
      expect(row).not.toHaveProperty('proposition');
      expect(row).not.toHaveProperty('avant');
      expect(row).not.toHaveProperty('structureAppliquee');
      expect(row?.fichesRangees).toBeGreaterThan(0);

      await serviceRole.revert({ planId });
      expect((await readRow(planId)).status).toBe('annulee');

      const again = await serviceRole.applyProposed({ planIds: [planId] });
      expect(again).toEqual({
        appliquees: [],
        ecartees: [],
        skipped: [planId],
        echecs: [],
      });

      const unknown = await serviceRole.applyProposed({ planIds: [-1] });
      expect(unknown).toEqual({
        appliquees: [],
        ecartees: [],
        skipped: [],
        echecs: [{ planId: -1, error: 'PLAN_NOT_FOUND' }],
      });
    });

    test('refuse de mettre en file quand le fournisseur n’est pas Albert', async () => {
      const repris = await setupPlanRepris();
      llmProvider = 'gemini';
      onTestFinished(() => {
        llmProvider = 'albert';
      });
      queueJobs.length = 0;

      await expect(
        asServiceRole().enqueue({ planIds: [repris.planId] })
      ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

      expect(queueJobs).toHaveLength(0);
      expect(await readRow(repris.planId)).toBeUndefined();
    });

    test('une mise en file refusée par la file met la ligne en échec', async () => {
      const enPanne = await setupPlanRepris();
      const suivant = await setupPlanRepris();
      queueJobs.length = 0;
      failNextQueueAdd = true;

      const result = await asServiceRole().enqueue({
        planIds: [enPanne.planId, suivant.planId],
      });

      expect(result).toEqual({
        enqueued: [suivant.planId],
        skipped: [],
        echecs: [
          { planId: enPanne.planId, error: expect.stringContaining('Redis') },
        ],
      });
      const row = await readRow(enPanne.planId);
      expect(row.status).toBe('echec');
      expect(row.motif).toBe('erreur_modele');
      expect(row.erreur).toContain('Redis injoignable');
      expect(queueJobs.map(({ data }) => data)).toEqual([
        {
          planId: suivant.planId,
          autoApply: false,
          enqueuedAt: expect.any(String),
        },
      ]);

      // Une ligne en échec repart au lot suivant.
      const again = await asServiceRole().enqueue({
        planIds: [enPanne.planId],
      });
      expect(again.enqueued).toEqual([enPanne.planId]);
    });

    test('un échec tardif de la file ne touche pas une demande plus récente', async () => {
      const plan = await setupPlanRepris();
      let nouvelleGeneration: string | null = null;
      failNextQueueAdd = true;
      // Pendant que Redis ne répond pas, une nouvelle demande reprend la ligne.
      beforeQueueAddFailure = async () => {
        await db.db
          .update(planRestructurationTable)
          .set({ createdAt: sql`now() - interval '2 hours'` })
          .where(eq(planRestructurationTable.planId, plan.planId));
        nouvelleGeneration = await restructurations.enqueue(plan);
      };

      const result = await asServiceRole().enqueue({ planIds: [plan.planId] });

      expect(result.echecs).toEqual([
        { planId: plan.planId, error: expect.stringContaining('Redis') },
      ]);
      expect(nouvelleGeneration).not.toBeNull();
      const row = await readRow(plan.planId);
      expect(row.status).toBe('en_file');
      expect(row.erreur).toBeNull();
      expect(row.createdAt).toBe(nouvelleGeneration);
    });
  }
);
