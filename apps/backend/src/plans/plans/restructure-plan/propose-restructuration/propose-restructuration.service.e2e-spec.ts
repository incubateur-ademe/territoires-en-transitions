import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { CollectiviteBucketRepository } from '@tet/backend/collectivites/documents/collectivite-bucket.repository';
import { buildRandomDocumentHash } from '@tet/backend/collectivites/documents/documents.test-fixture';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { demarcheDocumentTable } from '@tet/backend/demarches/shared/models/demarche-document.table';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { buildTestPdf } from '@tet/backend/plans/ai-plan-import/pipeline/__fixtures__/build-test-pdf';
import { buildInMemoryDocumentStorage } from '@tet/backend/plans/ai-plan-import/pipeline/__fixtures__/in-memory-document-storage';
import {
  effetsAttendusResponseSchema,
  secteursResponseSchema,
} from '@tet/backend/plans/ai-plan-import/pipeline/classify-secteurs/classify-secteurs.schema';
import { consolidationResponseSchema } from '@tet/backend/plans/ai-plan-import/pipeline/consolidate-actions/consolidate-actions.schema';
import { extractionResponseSchema } from '@tet/backend/plans/ai-plan-import/pipeline/extract-actions/extract-actions.schema';
import { qualitativeReviewResponseSchema } from '@tet/backend/plans/ai-plan-import/pipeline/qualitative-review/qualitative-review.schema';
import { scoringResponseSchema } from '@tet/backend/plans/ai-plan-import/pipeline/score-actions/score-actions.schema';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getDisposableTestApp, getTestDatabase } from '@tet/backend/test';
import {
  addTestUser,
  addTestUserWithIdIfAbsent,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import {
  LlmCompletionRequest,
  LlmRepository,
} from '@tet/backend/utils/llm/repositories/llm.repository';
import { success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { z, ZodType } from 'zod';
import { ApplyRestructurationService } from '../apply-restructuration/apply-restructuration.service';
import { planRestructurationTable } from '../models/plan-restructuration.table';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';
import { ProposeRestructurationService } from './propose-restructuration.service';
import { ProposeRestructurationWorker } from './propose-restructuration.worker';

const FICHE_TITRES = [
  'Rénover les bâtiments publics',
  'Développer les pistes cyclables',
  'Installer des panneaux solaires',
  'Réduire les déchets ménagers',
];

// Numérotée comme dans un document : le numéro se lit avant normalisation.
const DOCUMENT_ACTIONS = [
  { axe: 'Axe 1 Sobriété', titre: `Fiche n°12 : ${FICHE_TITRES[0]}` },
  { axe: 'Axe 1 Sobriété', titre: FICHE_TITRES[1] },
  { axe: 'Axe 2 Énergies renouvelables', titre: FICHE_TITRES[2] },
  { axe: 'Axe 3 Économie circulaire', titre: FICHE_TITRES[3] },
];

const PAST = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString();

const schemaKey = (schema: ZodType): string =>
  JSON.stringify(z.toJSONSchema(schema));

const llmCalls: string[] = [];

/** Un vrai `LlmService` sur un fournisseur factice, sans réseau. */
const buildFakeLlm = (): LlmService => {
  const indexes = DOCUMENT_ACTIONS.map((_, index) => index);
  const responses = new Map<string, unknown>([
    [
      schemaKey(extractionResponseSchema),
      DOCUMENT_ACTIONS.map(({ axe, titre }) => ({
        axe,
        'sous-axe': '',
        titre,
        description: `Description de ${titre}`,
        'sous-actions': [],
        objectifs: '',
        'structure pilote': '',
        'direction ou service pilote': '',
        'personne pilote': '',
        partenaires: '',
        budget: '',
        financements: '',
        'moyens humains': '',
        priorite: '',
        'date de debut': '',
        'date de fin': '',
        statut: '',
      })),
    ],
    [
      schemaKey(scoringResponseSchema),
      indexes.map((index) => ({ index, score: 95, explication: 'Fidèle' })),
    ],
    [schemaKey(consolidationResponseSchema), []],
    [
      schemaKey(secteursResponseSchema),
      indexes.map((index) => ({
        index,
        secteurs: ['tertiaire'],
        effetsAttendus: [],
        justification: 'Bâtiments.',
      })),
    ],
    [
      schemaKey(effetsAttendusResponseSchema),
      indexes.map((index) => ({ index, effetsAttendus: [] })),
    ],
    [schemaKey(qualitativeReviewResponseSchema), { avis: 'Plan cohérent.' }],
  ]);

  class FakeLlmRepository extends LlmRepository {
    readonly maxConcurrentCalls = 4;
    readonly maxInputTokensPerMinute = null;
    readonly maxRequestsPerMinute = null;
    readonly capabilities = { ocr: false, strategy: 'whole-document' as const };

    maxInputTokensFor(): number {
      return 60_000;
    }

    modelFor(): string {
      return 'modele-factice';
    }

    async complete(request: LlmCompletionRequest) {
      const key = request.jsonSchema ? JSON.stringify(request.jsonSchema) : '';
      llmCalls.push(key);
      const response = responses.get(key);
      if (response === undefined) {
        throw new Error('Schéma LLM inattendu dans le faux LLM');
      }
      return success({
        completed: true,
        text: JSON.stringify(response),
        usage: {
          promptTokens: 100,
          cachedTokens: 0,
          candidatesTokens: 20,
          thoughtsTokens: 0,
          totalTokens: 120,
        },
      });
    }
  }

  return new LlmService(new FakeLlmRepository());
};

const buildProgrammePdf = (): Buffer =>
  buildTestPdf([
    {
      kind: 'text',
      blocks: [
        { text: "Programme d'actions", y: 780, size: 16 },
        ...DOCUMENT_ACTIONS.flatMap(({ axe, titre }, index) => [
          { text: axe, y: 720 - index * 60 },
          { text: titre, y: 700 - index * 60 },
        ]),
      ],
    },
  ]);

describe('ProposeRestructurationService', { timeout: 60_000 }, () => {
  let app: INestApplication;
  let db: DatabaseService;
  let service: ProposeRestructurationService;
  let restructurations: PlanRestructurationRepository;

  beforeAll(async () => {
    app = await getDisposableTestApp({
      overrides: (moduleBuilder) => {
        moduleBuilder
          .overrideProvider(ProposeRestructurationWorker)
          .useValue({ onModuleInit: () => undefined });
        moduleBuilder.overrideProvider(LlmService).useValue(buildFakeLlm());
        moduleBuilder
          .overrideProvider(DocumentStorageService)
          .useValue(buildInMemoryDocumentStorage());
      },
    });
    db = await getTestDatabase(app);
    service = app.get(ProposeRestructurationService);
    restructurations = app.get(PlanRestructurationRepository);

    // Compte partagé par plusieurs specs : la fixture ne le supprime jamais.
    await addTestUserWithIdIfAbsent(db, {
      id: RESTRUCTURE_PLAN_ACTOR_ID,
      email: 'system@territoires-en-transitions.fr',
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    llmCalls.length = 0;
  });

  const setupPlanRepris = async ({
    withDocument,
  }: {
    withDocument: boolean;
  }) => {
    // Hooks joués en ordre inverse : plan et démarche, ajouts du cas, collectivité.
    const { collectivite, cleanup } = await addTestCollectivite(db);
    onTestFinished(cleanup);
    const collectiviteId = collectivite.id;
    const extraCleanups: Array<() => Promise<void>> = [];
    onTestFinished(async () => {
      for (const extraCleanup of extraCleanups) {
        await extraCleanup();
      }
    });

    const [plan] = await db.db
      .insert(axeTable)
      .values({
        nom: 'Plan repris de T&C',
        collectiviteId,
        source: 'reprise_tec',
      })
      .returning({ id: axeTable.id });
    let ficheIds: number[] = [];
    let demarcheId: number | null = null;
    onTestFinished(async () => {
      if (ficheIds.length > 0) {
        await db.db
          .delete(ficheActionAxeTable)
          .where(inArray(ficheActionAxeTable.ficheId, ficheIds));
        await db.db
          .delete(ficheActionTable)
          .where(inArray(ficheActionTable.id, ficheIds));
      }
      await db.db.delete(axeTable).where(eq(axeTable.plan, plan.id));
      // Démarches d'abord : elles retiennent le plan et les documents.
      if (demarcheId !== null) {
        await db.db
          .delete(demarcheTable)
          .where(eq(demarcheTable.id, demarcheId));
      }
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
    });

    const fiches = await db.db
      .insert(ficheActionTable)
      .values(
        FICHE_TITRES.map((titre) => ({
          titre,
          collectiviteId,
          createdAt: PAST,
          modifiedAt: PAST,
          modifiedBy: null,
        }))
      )
      .returning({ id: ficheActionTable.id });
    ficheIds = fiches.map(({ id }) => id);
    await db.db.insert(ficheActionAxeTable).values(
      ficheIds.map((ficheId) => ({
        ficheId,
        axeId: plan.id,
        createdBy: RESTRUCTURE_PLAN_ACTOR_ID,
      }))
    );

    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({ collectiviteId, type: 'pcaet', titre: 'PCAET repris' })
      .returning({ id: demarcheTable.id });
    demarcheId = demarche.id;
    await db.db
      .insert(demarchePlanActionTable)
      .values({ demarcheId: demarche.id, planActionId: plan.id });

    if (withDocument) {
      const hash = buildRandomDocumentHash();
      const [fichier] = await db.db
        .insert(bibliothequeFichierTable)
        .values({
          collectiviteId,
          hash,
          filename: 'programme-actions.pdf',
          confidentiel: false,
        })
        .returning({ id: bibliothequeFichierTable.id });
      await db.db.insert(demarcheDocumentTable).values({
        collectiviteId,
        demarcheId: demarche.id,
        documentId: 'pcaet_plan_actions',
        etape: 'aval',
        fichierId: fichier.id,
      });
      const bucketId = await app
        .get(CollectiviteBucketRepository)
        .findBucketId(collectiviteId);
      await app.get(DocumentStorageService).storeDocument({
        bucketId: bucketId ?? '',
        key: hash,
        content: buildProgrammePdf(),
        contentType: 'application/pdf',
      });
    }

    await restructurations.enqueue({
      planId: plan.id,
      demarcheId: demarche.id,
      collectiviteId,
    });

    return {
      planId: plan.id,
      ficheIds,
      collectiviteId,
      onCleanup: (fn: () => Promise<void>) => extraCleanups.push(fn),
    };
  };

  const readRow = async (planId: number) => {
    const [row] = await db.db
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return row;
  };

  const readFichesModifiedAt = (ficheIds: number[]) =>
    db.db
      .select({
        id: ficheActionTable.id,
        modifiedAt: ficheActionTable.modifiedAt,
      })
      .from(ficheActionTable)
      .where(inArray(ficheActionTable.id, ficheIds))
      .orderBy(asc(ficheActionTable.id));

  test('propose une restructuration sans rien écrire dans le plan', async () => {
    const { planId, ficheIds } = await setupPlanRepris({ withDocument: true });
    const before = await readFichesModifiedAt(ficheIds);

    const result = await service.propose(planId);

    expect(result).toEqual({ success: true, data: { status: 'proposee' } });
    const row = await readRow(planId);
    expect(row.status).toBe('proposee');
    expect(row.motif).toBeNull();
    expect(row.fichierId).not.toBeNull();
    expect(row.proposition?.document.origin).toBe('case_programme');
    expect(row.proposition?.fiches).toHaveLength(4);
    expect(
      row.proposition?.fiches.map(({ ficheId }) => ficheId).sort()
    ).toEqual([...ficheIds].sort());
    expect(llmCalls.length).toBeGreaterThan(0);

    const actions = row.proposition?.actions ?? [];
    const numeros = row.proposition?.numeros ?? [];
    expect(numeros).toHaveLength(actions.length);
    const numbered = actions.findIndex(
      ({ titre }) => titre === `12 ${FICHE_TITRES[0]}`
    );
    expect(numbered).toBeGreaterThanOrEqual(0);
    expect(numeros[numbered]).toBe('12');
    expect(numeros.filter((numero) => numero !== null)).toEqual(['12']);
    expect(
      row.proposition?.fiches.find(({ ficheId }) => ficheId === ficheIds[0])
        ?.titre
    ).toBe(`12 ${FICHE_TITRES[0]}`);

    const sousAxes = await db.db
      .select({ id: axeTable.id })
      .from(axeTable)
      .where(and(eq(axeTable.plan, planId), ne(axeTable.id, planId)));
    expect(sousAxes).toEqual([]);
    expect(await readFichesModifiedAt(ficheIds)).toEqual(before);

    // Une ligne qui n'est plus en file ne repasse pas par le modèle.
    llmCalls.length = 0;
    expect(await service.propose(planId)).toEqual({
      success: true,
      data: { status: 'proposee' },
    });
    expect(llmCalls).toEqual([]);
  });

  test('un plan sans document est écarté sans appel au modèle', async () => {
    const { planId } = await setupPlanRepris({ withDocument: false });

    const result = await service.propose(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    const row = await readRow(planId);
    expect(row.status).toBe('ecartee');
    expect(row.motif).toBe('sans_document');
    expect(llmCalls).toEqual([]);
  });

  test('un plan touché depuis l’import est écarté sans appel au modèle', async () => {
    const { planId, ficheIds, collectiviteId, onCleanup } =
      await setupPlanRepris({ withDocument: true });
    const other = await addTestUser(db, { collectiviteId });
    onCleanup(other.cleanup);
    await db.db
      .update(ficheActionTable)
      .set({ titre: 'Modifiée par la collectivité', modifiedBy: other.user.id })
      .where(eq(ficheActionTable.id, ficheIds[0]));

    const result = await service.propose(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    const row = await readRow(planId);
    expect(row.status).toBe('ecartee');
    expect(row.motif).toBe('plan_touche');
    expect(row.proposition).toBeNull();
    expect(llmCalls).toEqual([]);
  });

  test('une remise en file pendant la proposition n’est écrasée ni par la proposition ni par l’application de l’ancien job', async () => {
    const { planId, collectiviteId } = await setupPlanRepris({
      withDocument: true,
    });
    const ancienne = (await readRow(planId)).createdAt;
    let nouvelle = null as string | null;
    const storage = app.get(DocumentStorageService);
    const download = storage.downloadDocument.bind(storage);
    // Nouvelle demande pendant la lecture du document : la ligne, restée en file plus d'une heure, repart.
    const spy = vi
      .spyOn(storage, 'downloadDocument')
      .mockImplementationOnce(async (input) => {
        await db.db
          .update(planRestructurationTable)
          .set({
            createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
          })
          .where(eq(planRestructurationTable.planId, planId));
        nouvelle = await restructurations.enqueue({
          planId,
          demarcheId: null,
          collectiviteId,
        });
        return download(input);
      });
    onTestFinished(() => spy.mockRestore());

    const result = await service.propose(planId, { generation: ancienne });

    expect(nouvelle).not.toBeNull();
    expect(llmCalls.length).toBeGreaterThan(0);
    expect(result).toEqual({ success: true, data: { status: 'en_file' } });
    const row = await readRow(planId);
    expect(row.status).toBe('en_file');
    expect(row.createdAt).toBe(nouvelle);
    expect(row.proposition).toBeNull();
    expect(row.proposedAt).toBeNull();

    // La génération lue en base se compare sans perte : le nouveau job propose.
    expect(
      await service.propose(planId, { generation: nouvelle ?? '' })
    ).toEqual({ success: true, data: { status: 'proposee' } });

    const apply = await app
      .get(ApplyRestructurationService)
      .apply(planId, { generation: ancienne });
    expect(apply).toMatchObject({ success: false, error: 'NOT_PROPOSED' });
    expect((await readRow(planId)).status).toBe('proposee');
    const sousAxes = await db.db
      .select({ id: axeTable.id })
      .from(axeTable)
      .where(and(eq(axeTable.plan, planId), ne(axeTable.id, planId)));
    expect(sousAxes).toEqual([]);
  });

  test('une exception inattendue met la ligne en échec plutôt que de la laisser en file', async () => {
    const { planId } = await setupPlanRepris({ withDocument: true });
    const download = vi
      .spyOn(app.get(DocumentStorageService), 'downloadDocument')
      .mockRejectedValueOnce(new Error('stockage indisponible'));
    onTestFinished(() => download.mockRestore());

    const result = await service.propose(planId);

    expect(result).toEqual({ success: true, data: { status: 'echec' } });
    const row = await readRow(planId);
    expect(row.status).toBe('echec');
    expect(row.motif).toBe('erreur_modele');
    expect(row.erreur).toContain('stockage indisponible');
    expect(llmCalls).toEqual([]);
  });
});
