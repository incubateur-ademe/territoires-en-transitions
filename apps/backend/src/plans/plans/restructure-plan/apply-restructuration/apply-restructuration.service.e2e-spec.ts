import { INestApplication } from '@nestjs/common';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getDisposableTestApp, getTestDatabase } from '@tet/backend/test';
import {
  addTestUser,
  addTestUserWithIdIfAbsent,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { LlmRepository } from '@tet/backend/utils/llm/repositories/llm.repository';
import { StatutEnum } from '@tet/domain/plans';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { FicheActionRepository } from '@tet/backend/plans/fiches/fiche-action.repository';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { planRestructurationTable } from '../models/plan-restructuration.table';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { ProposeRestructurationRepository } from '../propose-restructuration/propose-restructuration.repository';
import { ProposeRestructurationService } from '../propose-restructuration/propose-restructuration.service';
import { ProposeRestructurationWorker } from '../propose-restructuration/propose-restructuration.worker';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';
import { ApplyRestructurationRepository } from './apply-restructuration.repository';
import { ApplyRestructurationService } from './apply-restructuration.service';
import {
  AXE_1,
  AXE_2,
  buildProposition,
  FICHE_TITRES,
  PAST,
  setupPlanPropose as setupPlanProposeFixture,
  SOUS_AXE_1_1,
} from './restructuration.test-fixture';

/** « Appliquer » n'appelle jamais le modèle. */
class ForbiddenLlmRepository extends LlmRepository {
  readonly maxConcurrentCalls = 1;
  readonly maxInputTokensPerMinute = null;
  readonly maxRequestsPerMinute = null;
  readonly capabilities = { ocr: false, strategy: 'whole-document' as const };

  maxInputTokensFor(): number {
    return 1;
  }

  modelFor(): string {
    return 'interdit';
  }

  async complete(): Promise<never> {
    throw new Error('Appel au modèle interdit pendant « appliquer »');
  }
}

describe('ApplyRestructurationService', { timeout: 60_000 }, () => {
  let app: INestApplication;
  let db: DatabaseService;
  let service: ApplyRestructurationService;
  let restructurations: PlanRestructurationRepository;
  let lignesEcritesExists: boolean;

  beforeAll(async () => {
    app = await getDisposableTestApp({
      overrides: (moduleBuilder) => {
        moduleBuilder
          .overrideProvider(ProposeRestructurationWorker)
          .useValue({ onModuleInit: () => undefined });
        moduleBuilder
          .overrideProvider(LlmService)
          .useValue(new LlmService(new ForbiddenLlmRepository()));
      },
    });
    db = await getTestDatabase(app);
    service = app.get(ApplyRestructurationService);
    restructurations = app.get(PlanRestructurationRepository);

    // Compte partagé par plusieurs specs : la fixture ne le supprime jamais.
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

  const setupPlanPropose = () =>
    setupPlanProposeFixture({
      db,
      restructurations,
      lignesEcritesExists,
    });

  const readRow = async (planId: number) => {
    const [row] = await db.db
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return row;
  };

  const readSousAxes = (planId: number) =>
    db.db
      .select({ id: axeTable.id, nom: axeTable.nom, parent: axeTable.parent })
      .from(axeTable)
      .where(and(eq(axeTable.plan, planId), ne(axeTable.id, planId)))
      .orderBy(asc(axeTable.id));

  const readAxeIdsOf = async (ficheId: number) =>
    (
      await db.db
        .select({ axeId: ficheActionAxeTable.axeId })
        .from(ficheActionAxeTable)
        .where(eq(ficheActionAxeTable.ficheId, ficheId))
    ).map(({ axeId }) => axeId);

  const readFiche = async (ficheId: number) => {
    const [fiche] = await db.db
      .select()
      .from(ficheActionTable)
      .where(eq(ficheActionTable.id, ficheId));
    return fiche;
  };

  const readAttribution = async (ficheId: number) => {
    const [row] = await db.db
      .select()
      .from(ficheActionSecteurAttributionTable)
      .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheId));
    return row;
  };

  test('range les fiches, remplit les champs vides et pose les secteurs', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const fiche3Before = await readFiche(ficheIds[3]);

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'appliquee' } });

    const sousAxes = await readSousAxes(planId);
    expect(sousAxes).toHaveLength(3);
    const axe1 = sousAxes.find(({ nom }) => nom === AXE_1);
    const sousAxe11 = sousAxes.find(({ nom }) => nom === SOUS_AXE_1_1);
    const axe2 = sousAxes.find(({ nom }) => nom === AXE_2);
    expect(axe1?.parent).toBe(planId);
    expect(axe2?.parent).toBe(planId);
    expect(sousAxe11?.parent).toBe(axe1?.id);

    expect(await readAxeIdsOf(ficheIds[0])).toEqual([sousAxe11?.id]);
    expect(await readAxeIdsOf(ficheIds[1])).toEqual([axe2?.id]);
    expect(await readAxeIdsOf(ficheIds[2])).toEqual([sousAxe11?.id]);
    expect(await readAxeIdsOf(ficheIds[3])).toEqual([planId]);

    const fiche0 = await readFiche(ficheIds[0]);
    expect(fiche0.titre).toBe(`1.1.1 ${FICHE_TITRES[0]}`);
    expect(fiche0.description).toContain('Isoler les écoles et la mairie.');
    expect(fiche0.modifiedBy).toBe(RESTRUCTURE_PLAN_ACTOR_ID);
    expect(fiche0.statut).toBe(StatutEnum.REALISE);
    expect(fiche0.jauge).toBe(100);
    const pilotes = await db.db
      .select()
      .from(ficheActionPiloteTable)
      .where(eq(ficheActionPiloteTable.ficheId, ficheIds[0]));
    expect(pilotes).toHaveLength(1);

    const fiche1 = await readFiche(ficheIds[1]);
    expect(fiche1.titre).toBe(FICHE_TITRES[1]);
    expect(fiche1.description).toBe('<p>Déjà décrite</p>');
    expect(fiche1.jauge).toBe(40);

    const fiche2 = await readFiche(ficheIds[2]);
    expect(fiche2.description).toBeNull();

    expect(await readFiche(ficheIds[3])).toEqual(fiche3Before);

    const attribution0 = await readAttribution(ficheIds[0]);
    expect(attribution0.origine).toBe('import_ia');
    expect(attribution0.secteurs).toEqual(['tertiaire']);
    const attribution1 = await readAttribution(ficheIds[1]);
    expect(attribution1.origine).toBe('manuelle');
    expect(attribution1.secteurs).toEqual(['eau']);

    const row = await readRow(planId);
    expect(row.status).toBe('appliquee');
    expect(row.appliedAt).not.toBeNull();
    expect(row.fichesRangees).toBe(3);
    expect(row.fichesEnrichies).toBe(1);
    expect(row.secteursPoses).toBe(1);
    expect(row.titresNumerotes).toBe(1);
    expect(row.structureAppliquee?.axes).toEqual(
      expect.arrayContaining([
        { id: axe1?.id, path: [AXE_1] },
        { id: sousAxe11?.id, path: [AXE_1, SOUS_AXE_1_1] },
        { id: axe2?.id, path: [AXE_2] },
      ])
    );
    expect(row.avant).toHaveLength(3);
    const avant0 = row.avant?.find(({ ficheId }) => ficheId === ficheIds[0]);
    expect(avant0).toEqual({
      ficheId: ficheIds[0],
      titre: FICHE_TITRES[0],
      axeIds: [planId],
      filledFields: expect.arrayContaining([
        'description',
        'pilotes',
        'statut',
      ]),
      secteurs: {
        origine: 'indisponible',
        secteurs: [],
        methode: null,
        justification: null,
        reponseCommuns: null,
      },
      secteursEcrits: true,
      valeursAvant: expect.objectContaining({
        description: null,
        statut: null,
      }),
      jauge: 0,
    });
    expect(avant0?.filledFields).not.toContain('titre');
    expect(avant0?.filledFields).not.toContain('axes');
    const avant1 = row.avant?.find(({ ficheId }) => ficheId === ficheIds[1]);
    expect(avant1).toEqual({
      ficheId: ficheIds[1],
      titre: FICHE_TITRES[1],
      axeIds: [planId],
      filledFields: [],
      secteurs: {
        origine: 'manuelle',
        secteurs: ['eau'],
        methode: null,
        justification: null,
        reponseCommuns: null,
      },
      secteursEcrits: false,
    });
    expect(avant1).not.toHaveProperty('jauge');

    if (lignesEcritesExists) {
      const lignes = await db.db.execute<{ ligne_id: string }>(sql`
        select ligne_id from reprise_tec.lignes_ecrites
        where table_cible = 'axe'
          and ligne_id in (select id from axe where plan = ${planId})`);
      expect(
        lignes.rows.map(({ ligne_id }) => Number(ligne_id)).sort()
      ).toEqual(sousAxes.map(({ id }) => id).sort());
    }
  });

  test('fond les libellés d’axe d’une proposition enregistrée avant leur unification', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const proposition = buildProposition(ficheIds);
    proposition.actions[2] = {
      ...proposition.actions[2],
      axe: 'Axe : Sobriété',
    };
    proposition.fiches[2] = {
      ...proposition.fiches[2],
      axisPath: ['Axe : Sobriété', SOUS_AXE_1_1],
    };
    await db.db
      .update(planRestructurationTable)
      .set({ proposition })
      .where(eq(planRestructurationTable.planId, planId));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'appliquee' } });
    const sousAxes = await readSousAxes(planId);
    expect(sousAxes.map(({ nom }) => nom).sort()).toEqual(
      [AXE_1, AXE_2, SOUS_AXE_1_1].sort()
    );
    const sousAxe11 = sousAxes.find(({ nom }) => nom === SOUS_AXE_1_1);
    expect(await readAxeIdsOf(ficheIds[2])).toEqual([sousAxe11?.id]);
  });

  test("n'écrit pas le statut quand la jauge est déjà saisie", async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .update(ficheActionTable)
      .set({ jauge: 30, modifiedAt: PAST, modifiedBy: null })
      .where(eq(ficheActionTable.id, ficheIds[0]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'appliquee' } });
    const fiche0 = await readFiche(ficheIds[0]);
    expect(fiche0.statut).toBeNull();
    expect(fiche0.jauge).toBe(30);
    expect(fiche0.description).toContain('Isoler les écoles et la mairie.');
    const avant0 = (await readRow(planId)).avant?.find(
      ({ ficheId }) => ficheId === ficheIds[0]
    );
    expect(avant0?.filledFields).not.toContain('statut');
    expect(avant0).not.toHaveProperty('jauge');
  });

  test('un plan touché après la proposition est écarté sans rien écrire', async () => {
    const { planId, ficheIds, collectiviteId, onCleanup } =
      await setupPlanPropose();
    const other = await addTestUser(db, { collectiviteId });
    onCleanup(other.cleanup);
    await db.db
      .update(ficheActionTable)
      .set({ titre: 'Modifiée par la collectivité', modifiedBy: other.user.id })
      .where(eq(ficheActionTable.id, ficheIds[0]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    const row = await readRow(planId);
    expect(row.status).toBe('ecartee');
    expect(row.motif).toBe('plan_touche');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readAxeIdsOf(ficheIds[1])).toEqual([planId]);
    expect((await readAttribution(ficheIds[0])).origine).toBe('indisponible');
  });

  test('une fiche retirée du plan après la proposition écarte le plan', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .delete(ficheActionAxeTable)
      .where(eq(ficheActionAxeTable.ficheId, ficheIds[2]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    expect((await readRow(planId)).motif).toBe('plan_touche');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readAxeIdsOf(ficheIds[2])).toEqual([]);
  });

  test('un second « appliquer » est refusé et ne crée rien', async () => {
    const { planId } = await setupPlanPropose();
    expect(await service.apply(planId)).toEqual({
      success: true,
      data: { status: 'appliquee' },
    });

    const second = await service.apply(planId);

    expect(second).toMatchObject({ success: false, error: 'NOT_PROPOSED' });
    expect(await readSousAxes(planId)).toHaveLength(3);
    expect((await readRow(planId)).status).toBe('appliquee');
  });

  const buildWorker = (provider = 'albert') => {
    const configuration = app.get(ConfigurationService);
    return new ProposeRestructurationWorker(
      app.get(ProposeRestructurationService),
      app.get(ProposeRestructurationRepository),
      service,
      restructurations,
      {
        get: (key: Parameters<ConfigurationService['get']>[0]) =>
          key === 'LLM_PROVIDER' ? provider : configuration.get(key),
      } as ConfigurationService
    );
  };

  const currentEnqueuedAt = async (planId: number) =>
    (await readRow(planId)).createdAt;

  /** Repasse la ligne en file comme un nouvel `enqueue` ; rend la génération du job. */
  const requeue = async (planId: number, collectiviteId: number) => {
    await restructurations.markEchec(planId, 'erreur_modele', 'remise en file');
    const createdAt = await restructurations.enqueue({
      planId,
      demarcheId: null,
      collectiviteId,
    });
    if (createdAt === null) throw new Error('remise en file refusée');
    return createdAt;
  };

  test('le job applique la proposition seulement quand autoApply est demandé', async () => {
    const { planId } = await setupPlanPropose();
    const worker = buildWorker();
    const enqueuedAt = await currentEnqueuedAt(planId);

    await worker.run({ planId, autoApply: false, enqueuedAt });
    expect((await readRow(planId)).status).toBe('proposee');
    expect(await readSousAxes(planId)).toEqual([]);

    await worker.run({ planId, autoApply: true, enqueuedAt });
    expect((await readRow(planId)).status).toBe('appliquee');
    expect(await readSousAxes(planId)).toHaveLength(3);
  });

  test('un job d’une mise en file antérieure ne propose ni n’applique', async () => {
    const { planId, collectiviteId } = await setupPlanPropose();
    const first = await requeue(planId, collectiviteId);
    const second = await requeue(planId, collectiviteId);
    expect(second).not.toBe(first);
    const propose = vi.spyOn(app.get(ProposeRestructurationService), 'propose');
    const apply = vi.spyOn(service, 'apply');
    onTestFinished(() => {
      propose.mockRestore();
      apply.mockRestore();
    });

    await buildWorker().run({ planId, autoApply: true, enqueuedAt: first });

    expect(propose).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect((await readRow(planId)).status).toBe('en_file');
    expect(await readSousAxes(planId)).toEqual([]);
  });

  test('le job ne propose pas quand le backend n’est plus sous Albert', async () => {
    const { planId, collectiviteId } = await setupPlanPropose();
    const enqueuedAt = await requeue(planId, collectiviteId);
    const propose = vi.spyOn(app.get(ProposeRestructurationService), 'propose');
    onTestFinished(() => propose.mockRestore());

    await buildWorker('gemini').run({ planId, autoApply: true, enqueuedAt });

    expect(propose).not.toHaveBeenCalled();
    const row = await readRow(planId);
    expect(row.status).toBe('echec');
    expect(row.motif).toBe('erreur_modele');
    expect(row.erreur).toBe('fournisseur de modèle non autorisé : gemini');
    expect(await readSousAxes(planId)).toEqual([]);
  });

  test('un échec avant le verrou laisse la ligne telle quelle', async () => {
    const { planId } = await setupPlanPropose();
    const lock = vi
      .spyOn(app.get(ApplyRestructurationRepository), 'lockRestructuration')
      .mockRejectedValueOnce(new Error('connexion perdue'));
    onTestFinished(() => lock.mockRestore());

    const result = await service.apply(planId);

    expect(result).toMatchObject({ success: false, error: 'DATABASE_ERROR' });
    const row = await readRow(planId);
    expect(row.status).toBe('proposee');
    expect(row.erreur).toBeNull();
    expect(await readSousAxes(planId)).toEqual([]);
  });

  test('une erreur d’écriture annule tout et met la ligne en échec', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const fiche0Before = await readFiche(ficheIds[0]);
    const applyUpdate = vi
      .spyOn(app.get(FicheActionRepository), 'applyUpdate')
      .mockRejectedValueOnce(new Error('écriture impossible'));
    onTestFinished(() => applyUpdate.mockRestore());

    const result = await service.apply(planId);

    expect(result).toMatchObject({ success: false, error: 'DATABASE_ERROR' });
    const row = await readRow(planId);
    expect(row.status).toBe('echec');
    expect(row.motif).toBe('erreur_application');
    expect(row.erreur).toContain('écriture impossible');
    expect(row.appliedAt).toBeNull();
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readAxeIdsOf(ficheIds[0])).toEqual([planId]);
    expect(await readFiche(ficheIds[0])).toEqual(fiche0Before);

    // Plus `proposee` : un nouveau lot ne la reprend pas.
    expect(await service.apply(planId)).toMatchObject({
      success: false,
      error: 'NOT_PROPOSED',
    });
  });

  test('une ligne proposée sans proposition passe en échec et sort du lot', async () => {
    const { planId } = await setupPlanPropose();
    await db.db
      .update(planRestructurationTable)
      .set({ proposition: null })
      .where(eq(planRestructurationTable.planId, planId));

    const result = await service.apply(planId);

    expect(result).toMatchObject({
      success: false,
      error: 'INVALID_PROPOSITION',
    });
    const row = await readRow(planId);
    expect(row.status).toBe('echec');
    expect(row.motif).toBe('erreur_application');
    expect(row.erreur).toContain('proposition illisible');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await service.apply(planId)).toMatchObject({
      success: false,
      error: 'NOT_PROPOSED',
    });
  });

  test('une proposition illisible met la ligne en échec sans rien écrire', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const fiche0Before = await readFiche(ficheIds[0]);
    await db.db
      .update(planRestructurationTable)
      .set({ proposition: { version: 1, fiches: 'abîmée' } as never })
      .where(eq(planRestructurationTable.planId, planId));

    const result = await service.apply(planId);

    expect(result).toMatchObject({
      success: false,
      error: 'INVALID_PROPOSITION',
    });
    const row = await readRow(planId);
    expect(row.status).toBe('echec');
    expect(row.motif).toBe('erreur_application');
    expect(row.erreur).toContain('proposition illisible');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readFiche(ficheIds[0])).toEqual(fiche0Before);
  });
});
