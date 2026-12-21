import { deleteSyntheticStorageObjects } from '@tet/backend/collectivites/documents/documents.test-fixture';
import { annexeTable } from '@tet/backend/collectivites/documents/models/annexe.table';
import {
  ElectrificationEngagementCodeEnum as EngagementCode,
  electrificationCatalogueFixture as electrificationConfig,
  buildInMemoryElectrificationData,
} from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.test-fixture';
import { ElectrificationDataService } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.service';
import { getQueueToken } from '@nestjs/bullmq';
import { render } from '@react-email/components';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { storageObjectTable } from '@tet/backend/collectivites/documents/models/storage-object.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { indicateurSourceMetadonneeTable } from '@tet/backend/indicateurs/shared/models/indicateur-source-metadonnee.table';
import { indicateurValeurTable } from '@tet/backend/indicateurs/valeurs/indicateur-valeur.table';
import { axeIndicateurTable } from '@tet/backend/plans/fiches/shared/models/axe-indicateur.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionIndicateurTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-indicateur.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { planActionTypeTable } from '@tet/backend/plans/fiches/shared/models/plan-action-type.table';
import { ImportPlanService } from '@tet/backend/plans/plans/import-plan-aggregate/import-plan.service';
import {
  getAuthUserFromUserCredentials,
  getDisposableTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { addAndEnableUserSuperAdminMode } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import SupabaseService from '@tet/backend/utils/database/supabase.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { FakeLlmRepository } from '@tet/backend/utils/llm/repositories/fake/fake-llm.repository';
import { failure, success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  ELECTRIFICATION_PLAN_TYPE_KEY,
  ElectrificationConfig,
  ElectrificationLaureatsConfig,
  PlanStatusEnum,
} from '@tet/domain/plans';
import { CollectiviteRole, PlatformRole } from '@tet/domain/users';
import { FeatureFlagEnum, NotifiedOnEnum } from '@tet/domain/utils';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import assert from 'node:assert';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { LlmCallEvent } from '@tet/backend/utils/llm/llm-observer';
import { readEvalInput } from '../eval/read-eval-input';
import { evaluateImport } from '../eval/evaluate-import';
import { ElectrificationEvalProfile } from './eval/electrification-eval-profile';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { AiPlanImportJobRepository } from '../ai-plan-import-job.repository';
import { AI_PLAN_IMPORT_SOURCE_BUCKET } from '../ai-plan-import.constants';
import { AiPlanImportErrorEnum } from '../ai-plan-import.errors';
import { AI_PLAN_IMPORT_QUEUE_NAME } from '../ai-plan-import.queue';
import { DOCX_MIME } from '../enqueue-import/detect-source-mime-type';
import { EnqueueImportService } from '../enqueue-import/enqueue-import.service';
import { GenerateImportDraftService } from '../generate-import-draft/generate-import-draft.service';
import { GenerateImportDraftWorker } from '../generate-import-draft/generate-import-draft.worker';
import { aiPlanImportJobTable } from '../models/ai-plan-import-job.table';
import { aiPlanImportStepRunTable } from '../models/ai-plan-import-step-run.table';
import { AiPlanImportProfileEnum } from '../models/import-profile';
import { NotifyPlanImportService } from '../notify-plan-import/notify-plan-import.service';
import { buildInMemoryDocumentStorage } from '../pipeline/__fixtures__/in-memory-document-storage';
import {
  buildElectrificationDocument,
  buildElectrificationPdfFixture,
} from './extract-plan/__fixtures__/electrification-document.test-fixture';
import { buildTestPdf } from '../pipeline/__fixtures__/build-test-pdf';
import { PrepareElectrificationImportService } from './extract-plan/prepare-electrification-import.service';

describe('Évaluation CLI par profil', () => {
  let directory: string;
  const profiles = [new ElectrificationEvalProfile()];

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'electrification-eval-'));
  });
  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  test.each(['docx', 'pdf', 'échec OCR'] as const)(
    "évalue le canevas %s depuis les arguments jusqu'au rapport avec un faux LLM",
    async (kind) => {
      const source = join(
        directory,
        kind === 'docx' ? 'source.docx' : 'source.pdf'
      );
      const catalogue = join(directory, 'catalogue.json');
      const output = join(directory, 'resultat.json');
      const pdf = buildElectrificationPdfFixture();
      const repository = new FakeLlmRepository();
      const events: LlmCallEvent[] = [];
      const llm = new LlmService(repository, {
        onCall: (event) => events.push(event),
      });
      const close = vi.fn(async () => undefined);
      const createLlm = vi.fn(async () => ({
        llm,
        events,
        provider: 'fake',
        model: 'fake-model',
        close,
      }));
      let buffer =
        kind === 'docx' ? await buildElectrificationDocument() : pdf.buffer;
      if (kind === 'échec OCR') {
        repository.capabilities.ocr = true;
        const jpeg = await sharp({
          create: { width: 10, height: 10, channels: 3, background: 'black' },
        })
          .jpeg()
          .toBuffer();
        buffer = buildTestPdf(
          [0, 1].map(() => ({
            kind: 'image' as const,
            jpeg,
            width: 10,
            height: 10,
          }))
        );
        vi.spyOn(repository, 'complete')
          .mockResolvedValueOnce(
            success({
              completed: true,
              text: 'Première page transcrite',
              usage: {
                ...emptyTokenUsage(),
                promptTokens: 10,
                candidatesTokens: 5,
                totalTokens: 15,
              },
            })
          )
          .mockResolvedValue(failure({ kind: 'truncated' }));
      } else {
        vi.spyOn(repository, 'complete').mockImplementation(async (request) =>
          success({
            completed: true,
            text: JSON.stringify(
              pdf.layout(JSON.parse(request.prompt).fragments)
            ),
            usage: emptyTokenUsage(),
          })
        );
      }
      await writeFile(source, buffer);
      await writeFile(catalogue, JSON.stringify(electrificationConfig));
      const input = await readEvalInput({
        profiles,
        args: [
          '--file',
          source,
          '--out',
          output,
          '--profile',
          AiPlanImportProfileEnum.ELECTRIFICATION,
          '--catalogue',
          catalogue,
        ],
      });
      assert(input.mode === 'profile', JSON.stringify(input));
      expect(createLlm).not.toHaveBeenCalled();
      const code = await evaluateImport(input, vi.fn(), createLlm);
      const report = JSON.parse(await readFile(output, 'utf-8'));
      expect(code).toBe(kind === 'échec OCR' ? 1 : 0);
      expect(report).toMatchObject({
        profile: AiPlanImportProfileEnum.ELECTRIFICATION,
        referencesResolved: false,
        stage: kind === 'échec OCR' ? 'document' : 'extraction',
        status: kind === 'échec OCR' ? 'failed' : 'done',
        metrics: { calls: kind === 'docx' ? 0 : kind === 'pdf' ? 2 : 3 },
      });
      if (kind === 'échec OCR') {
        expect(report).toMatchObject({
          checkpoint: null,
          report: { issues: [{ code: 'ELECTRIFICATION_DOCUMENT_OCR_FAILED' }] },
          metrics: { failedCalls: 2, tokens: { totalTokens: 15 } },
        });
      } else {
        expect(report.checkpoint).toMatchObject({
          documentKind: kind,
          response: {
            fiches: [
              {
                champs: {
                  titre:
                    kind === 'docx'
                      ? 'Action synthétique'
                      : 'Action PDF synthétique',
                },
              },
            ],
          },
        });
      }
      expect(createLlm).toHaveBeenCalledTimes(kind === 'docx' ? 0 : 1);
      expect(close).toHaveBeenCalledTimes(kind === 'docx' ? 0 : 1);
    }
  );

  test.each([
    {
      args: ['--profile', AiPlanImportProfileEnum.ELECTRIFICATION],
      message: '--catalogue <json> est obligatoire',
    },
    {
      args: [
        '--profile',
        AiPlanImportProfileEnum.ELECTRIFICATION,
        '--no-sous-actions',
      ],
      message: "--no-sous-actions n'est pas applicable",
    },
    {
      args: [
        '--profile',
        AiPlanImportProfileEnum.GENERIC,
        '--catalogue',
        'catalogue.json',
      ],
      message: '--catalogue est réservé au profil',
    },
  ])(
    'refuse les options invalides avant de lire la source : $message',
    async ({ args, message }) => {
      expect(
        await readEvalInput({
          profiles,
          args: ['--file', join(directory, 'absent.docx'), ...args],
        })
      ).toMatchObject({
        mode: 'exit',
        code: 1,
        message: expect.stringContaining(message),
      });
    }
  );

  test("annonce dans l'aide les options refusées par le profil", async () => {
    const help = await readEvalInput({ profiles, args: ['--help'] });
    assert(help.mode === 'exit');
    expect(help.code).toBe(0);
    expect(help.message).toContain(
      `--profile ${AiPlanImportProfileEnum.ELECTRIFICATION} --catalogue <json>`
    );
    expect(help.message).toMatch(/incompatible avec [^\n]*--type-plan/);
    expect(
      await readEvalInput({
        profiles,
        args: [
          '--file',
          join(directory, 'absent.docx'),
          '--profile',
          AiPlanImportProfileEnum.ELECTRIFICATION,
          '--type-plan',
          'Mobilité',
        ],
      })
    ).toMatchObject({
      mode: 'exit',
      code: 1,
      message: expect.stringContaining("--type-plan n'est pas applicable"),
    });
  });

  test.each([AiPlanImportProfileEnum.GENERIC, AiPlanImportProfileEnum.PCAET])(
    'conserve les choix et les options du profil %s',
    async (profile) => {
      const file = join(directory, 'source.csv');
      await writeFile(file, 'axe;titre\nMobilité;Covoiturage');
      const input = await readEvalInput({
        profiles,
        args: [
          '--file',
          file,
          '--profile',
          profile,
          '--type-plan',
          'Mobilité',
          '--no-verifications',
          '--action-level',
          'etape',
        ],
      });
      expect(input).toMatchObject({
        mode: 'generic',
        mimeType: 'text/csv',
        options: {
          profile,
          withSecteurs: profile === AiPlanImportProfileEnum.PCAET,
          planTypeLabel:
            profile === AiPlanImportProfileEnum.PCAET ? undefined : 'Mobilité',
          withVerifications: false,
          withSousActions: true,
          choices: [{ kind: 'action-level', actionLevel: 'etape' }],
        },
      });
    }
  );

  test('conserve la lecture seule sans démarrer le modèle', async () => {
    const file = join(directory, 'source.csv');
    await writeFile(file, 'axe;titre\nMobilité;Covoiturage');
    const input = await readEvalInput({
      profiles,
      args: ['--file', file, '--lecture-seule'],
    });
    assert(input.mode === 'workbook');
    const createLlm = vi.fn(() => {
      throw new Error('Modèle interdit en lecture seule');
    });
    expect(await evaluateImport(input, vi.fn(), createLlm)).toBe(0);
    expect(createLlm).not.toHaveBeenCalled();
  });
});

describe(
  'Import Électrification — parcours complet',
  { timeout: 60_000 },
  () => {
    const catalogue = structuredClone(electrificationConfig);
    const data = buildInMemoryElectrificationData({
      catalogue: () => catalogue,
      laureats: () => laureats,
    });
    const laureats: ElectrificationLaureatsConfig = {
      source: 'Liste synthétique pour le parcours e2e',
      version: 'full-flow-test',
      validFrom: '2000-01-01T00:00:00.000Z',
      validUntil: '2100-01-01T00:00:00.000Z',
      laureats: [],
    };
    const llm = new FakeLlmRepository();
    const storage = buildInMemoryDocumentStorage();
    const uploadedObjects: { id: string; bucketId: string; key: string }[] = [];
    const queue = { add: vi.fn().mockResolvedValue({ id: 'fake-job' }) };
    let app: INestApplication;
    let db: DatabaseService;
    let router: TrpcRouter;
    let worker: GenerateImportDraftService;
    let repository: AiPlanImportJobRepository;
    let typeId: number;
    let validatedCatalogue: ElectrificationConfig;
    let flagsEnabled: boolean;
    let fixture: Awaited<ReturnType<typeof addTestCollectiviteAndUser>>;
    let support: Awaited<ReturnType<typeof addTestCollectiviteAndUser>>;
    let disableSupport: () => Promise<void>;
    const definitions: number[] = [];
    const qualitativeEngagements = [
      {
        libelle:
          "Le territoire s'engage à travailler à un décommissionnement de certaines portions du réseau de gaz.",
      },
      {
        libelle:
          "Le territoire s'engage à identifier un site clés en main pour l'installation de stations de recharge de poids lourds électriques.",
      },
    ];
    const user = () => getAuthUserFromUserCredentials(fixture.user);
    const collectiviteId = () => fixture.collectivite.id;
    const status = (jobId: string) =>
      router
        .createCaller({ user: user() })
        .plans.aiImport.getAiImportStatus({ jobId });
    const readJob = async (jobId: string) => {
      const [job] = await db.db
        .select()
        .from(aiPlanImportJobTable)
        .where(eq(aiPlanImportJobTable.id, jobId));
      assert(job);
      return job;
    };
    const readAxes = () =>
      db.db
        .select()
        .from(axeTable)
        .where(eq(axeTable.collectiviteId, collectiviteId()));
    const readFiches = () =>
      db.db
        .select()
        .from(ficheActionTable)
        .where(eq(ficheActionTable.collectiviteId, collectiviteId()));
    const readValeurs = () =>
      db.db
        .select()
        .from(indicateurValeurTable)
        .where(eq(indicateurValeurTable.collectiviteId, collectiviteId()));
    const enqueue = async (
      document:
        | Parameters<typeof buildElectrificationDocument>[0]
        | { buffer: Buffer; filename: string; mimeType: string } = {},
      requester = user()
    ) => {
      const file =
        document && 'buffer' in document
          ? document
          : {
              buffer: await buildElectrificationDocument(document),
              filename: 'plan-electrification.docx',
              mimeType: DOCX_MIME,
            };
      const result = await app.get(EnqueueImportService).enqueue({
        collectiviteId: collectiviteId(),
        user: requester,
        file: {
          ...file,
          size: file.buffer.length,
        },
        options: {
          profile: AiPlanImportProfileEnum.ELECTRIFICATION,
          origine: 'page',
          planName: 'Plan Électrification synthétique',
          planType: typeId,
          instructions: '',
          withSousActions: true,
          withVerifications: false,
          disabledFields: [],
        },
      });
      assert(result.success, JSON.stringify(result));
      expect(result.data.planId).toBeNull();
      return result.data.jobId;
    };

    beforeAll(async () => {
      app = await getDisposableTestApp({
        overrides: (builder) => {
          builder.overrideProvider(LlmService).useValue(new LlmService(llm));
          builder.overrideProvider(GenerateImportDraftWorker).useValue({});
          builder
            .overrideProvider(getQueueToken(AI_PLAN_IMPORT_QUEUE_NAME))
            .useValue(queue);
          builder.overrideProvider(DocumentStorageService).useValue(storage);
          builder.overrideProvider(ElectrificationDataService).useValue(data);
        },
      });
      db = await getTestDatabase(app);
      router = await getTestRouter(app);
      worker = app.get(GenerateImportDraftService);
      repository = app.get(AiPlanImportJobRepository);
      const [type] = await db.db
        .select()
        .from(planActionTypeTable)
        .where(
          and(
            eq(
              planActionTypeTable.categorie,
              ELECTRIFICATION_PLAN_TYPE_KEY.categorie
            ),
            eq(planActionTypeTable.type, ELECTRIFICATION_PLAN_TYPE_KEY.type)
          )
        );
      assert(type, 'La migration doit créer le type Plan Électrification');
      typeId = type.id;
      for (const engagement of catalogue.engagements) {
        for (const cible of engagement.cibles) {
          cible.identifiantReferentiel = `full-flow-${randomUUID()}`;
          cible.periodicite = 'annuelle';
          cible.validation = 'validated';
          assert(cible.unite);
          const [definition] = await db.db
            .insert(indicateurDefinitionTable)
            .values({
              identifiantReferentiel: cible.identifiantReferentiel,
              titre: `Cible synthétique ${engagement.code}`,
              unite: cible.unite,
              periodicite: 'annuelle',
            })
            .returning();
          definitions.push(definition.id);
        }
      }
      catalogue.sousAxes = [];
      catalogue.fiches = { actions: [], indicateurs: [] };
      validatedCatalogue = structuredClone(catalogue);
      support = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
      });
      const supportUser = getAuthUserFromUserCredentials(support.user);
      ({ cleanup: disableSupport } = await addAndEnableUserSuperAdminMode({
        app,
        caller: router.createCaller({ user: supportUser }),
        userId: supportUser.id,
      }));
    });

    beforeEach(async () => {
      llm.capabilities.ocr = false;
      uploadedObjects.length = 0;
      // La bibliothèque utilise Supabase directement ; le worker utilise DocumentStorageService.
      vi.spyOn(app.get(SupabaseService), 'saveInStorage').mockImplementation(
        async ({ bucket, path, file, mimeType }) => {
          assert(Buffer.isBuffer(file));
          const contentType = mimeType ?? 'application/octet-stream';
          const stored = await storage.storeDocument({
            bucketId: bucket,
            key: path,
            content: file,
            contentType,
          });
          assert(stored.success);
          const metadata = { mimetype: contentType, size: file.length };
          // Simule uniquement les métadonnées écrites par l'API Storage.
          const {
            rows: [object],
          } = await db.db.execute<{ id: string }>(sql`
            insert into ${storageObjectTable} (bucket_id, name, metadata)
            values (${bucket}, ${path}, ${JSON.stringify(metadata)}::jsonb)
            returning ${storageObjectTable.id}
          `);
          assert(object);
          uploadedObjects.push({ id: object.id, bucketId: bucket, key: path });
          return success({
            id: object.id,
            path,
            fullPath: `${bucket}/${path}`,
          });
        }
      );
      // Le parcours ne dépend pas des jobs en cours hors de cette application de test.
      vi.spyOn(repository, 'countInFlight').mockResolvedValue(success(0));
      fixture = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.EDITION },
      });
      laureats.laureats = [
        {
          reference: `laureat-${collectiviteId()}`,
          collectiviteId: collectiviteId(),
        },
      ];
      Object.assign(catalogue, structuredClone(validatedCatalogue));
      data.catalogues.clear();
      flagsEnabled = true;
      queue.add.mockClear();
      vi.spyOn(app.get(TrackingService), 'capture').mockImplementation(
        () => undefined
      );
      vi.spyOn(app.get(TrackingService), 'isFeatureEnabled').mockImplementation(
        async (key) =>
          flagsEnabled &&
          key === FeatureFlagEnum['IS-ELECTRIFICATION-PLAN-CREATION-ENABLED']
      );
      vi.spyOn(
        app.get(ImportPlanService),
        'notifyCreatedFiches'
      ).mockResolvedValue(undefined);
      vi.spyOn(
        app.get(NotifyPlanImportService),
        'notifyPlanImported'
      ).mockResolvedValue(failure('DATABASE_ERROR'));
      vi.spyOn(llm, 'complete');
      vi.spyOn(llm, 'chat');
    });

    afterEach(async () => {
      vi.restoreAllMocks();
      await db.db
        .delete(notificationTable)
        .where(
          and(
            eq(notificationTable.createdBy, user().id),
            eq(
              notificationTable.notifiedOn,
              NotifiedOnEnum['PLANS.AI_IMPORT.FAILED']
            )
          )
        );
      const axes = await readAxes();
      const metadataIds = axes.flatMap((axe) =>
        axe.indicateurSourceMetadonneeId === null
          ? []
          : [axe.indicateurSourceMetadonneeId]
      );
      const fiches = db.db
        .select({ id: ficheActionTable.id })
        .from(ficheActionTable)
        .where(eq(ficheActionTable.collectiviteId, collectiviteId()));
      await db.db
        .delete(aiPlanImportJobTable)
        .where(eq(aiPlanImportJobTable.collectiviteId, collectiviteId()));
      await db.db.delete(ficheActionAxeTable).where(
        or(
          inArray(ficheActionAxeTable.ficheId, fiches),
          inArray(
            ficheActionAxeTable.axeId,
            axes.map(({ id }) => id)
          )
        )
      );
      await db.db.delete(axeIndicateurTable).where(
        inArray(
          axeIndicateurTable.axeId,
          axes.map(({ id }) => id)
        )
      );
      await db.db
        .delete(ficheActionTable)
        .where(eq(ficheActionTable.collectiviteId, collectiviteId()));
      await db.db
        .delete(axeTable)
        .where(eq(axeTable.collectiviteId, collectiviteId()));
      await db.db
        .delete(indicateurValeurTable)
        .where(eq(indicateurValeurTable.collectiviteId, collectiviteId()));
      await db.db
        .delete(indicateurDefinitionTable)
        .where(eq(indicateurDefinitionTable.collectiviteId, collectiviteId()));
      if (metadataIds.length)
        await db.db
          .delete(indicateurSourceMetadonneeTable)
          .where(inArray(indicateurSourceMetadonneeTable.id, metadataIds));
      await db.db
        .delete(bibliothequeFichierTable)
        .where(eq(bibliothequeFichierTable.collectiviteId, collectiviteId()));
      if (uploadedObjects.length) {
        await deleteSyntheticStorageObjects(
          db,
          inArray(
            storageObjectTable.id,
            uploadedObjects.map(({ id }) => id)
          )
        );
        for (const object of uploadedObjects)
          await storage.removeDocument(object);
      }
      await fixture.cleanup();
    });

    afterAll(async () => {
      await db.db
        .delete(indicateurDefinitionTable)
        .where(inArray(indicateurDefinitionTable.id, definitions));
      // La source est partagée entre suites ; seules nos métadonnées sont nettoyées.
      await disableSupport();
      await support.cleanup();
      await app.close();
    });

    test.each(['texte', 'grille', 'mixte', 'scan'] as const)(
      'importe un PDF %s avec les règles de création, de rattachement et de reprise existantes',
      async (kind) => {
        const [existing] =
          kind === 'texte'
            ? await db.db
                .insert(ficheActionTable)
                .values({
                  collectiviteId: collectiviteId(),
                  titre: 'Titre existant conservé',
                })
                .returning()
            : [];
        const target = existing
          ? `https://app.territoiresentransitions.fr/collectivite/${collectiviteId()}/plans/fiches/${
              existing.id
            }`
          : undefined;
        const pdf = buildElectrificationPdfFixture(target, kind);
        llm.capabilities.ocr = kind === 'scan';
        const buffer =
          kind !== 'scan'
            ? pdf.buffer
            : buildTestPdf([
                { kind: 'text', blocks: [] },
                // Carré synthétique en CCITT groupe 4. Sans décodeur, la page semble blanche.
                {
                  kind: 'ccitt',
                  width: 32,
                  height: 32,
                  data: Buffer.from(
                    '26a0d5fffc8b57ffffffffffffffe3fffc004004',
                    'hex'
                  ),
                },
              ]);
        const complete = vi.mocked(llm.complete);
        if (kind === 'scan')
          complete.mockResolvedValueOnce(failure({ kind: 'truncated' }));
        complete.mockImplementation(async (request) =>
          success({
            completed: true,
            text: request.images?.length
              ? `${pdf.transcription}\n2/2`
              : JSON.stringify(
                  pdf.layout(JSON.parse(request.prompt).fragments)
                ),
            usage: {
              ...emptyTokenUsage(),
              promptTokens: 10,
              candidatesTokens: 2,
              totalTokens: 12,
            },
          })
        );
        if (kind === 'texte')
          vi.spyOn(repository, 'markDone').mockResolvedValueOnce(
            failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR)
          );
        const jobId = await enqueue({
          buffer,
          filename: 'convention.pdf',
          mimeType: 'application/pdf',
        });

        await worker.generate(jobId);

        if (kind === 'texte') {
          expect(await status(jobId)).toMatchObject({
            status: 'failed',
            resumable: true,
          });
          const job = await readJob(jobId);
          expect(job.checkpoint).toMatchObject({
            documentKind: 'pdf',
            tokens: { totalTokens: 24 },
            response: {
              fiches: [
                expect.objectContaining({
                  sousActions: [
                    expect.objectContaining({
                      champs: expect.objectContaining({
                        titre: 'Préparer les travaux',
                      }),
                    }),
                  ],
                  indicateurs: [expect.any(Object)],
                }),
              ],
            },
            sources: expect.arrayContaining([
              expect.objectContaining({
                text: 'Fiche existante',
                links: [expect.objectContaining({ target, kind: 'hyperlink' })],
              }),
            ]),
          });
          expect(
            (
              await storage.downloadDocument({
                bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
                key: job.sourcePath,
              })
            ).success
          ).toBe(false);
          await router
            .createCaller({
              user: getAuthUserFromUserCredentials(support.user),
            })
            .plans.aiImport.resumeAiImport({ jobId });
          await worker.generate(jobId);
        }
        expect(await status(jobId)).toMatchObject({
          status: 'done',
          report: {
            issues: expect.arrayContaining([
              expect.objectContaining({
                code: 'ELECTRIFICATION_PDF_LAYOUT_INTERPRETED',
                kind: 'warning',
              }),
            ]),
          },
        });
        const fiches = await readFiches();
        expect(fiches).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              titre: existing
                ? 'Titre existant conservé'
                : 'Action PDF synthétique',
            }),
          ])
        );
        if (existing) {
          expect(
            await db.db
              .select()
              .from(ficheActionAxeTable)
              .where(eq(ficheActionAxeTable.ficheId, existing.id))
          ).not.toHaveLength(0);
          // Une fiche TeT référencée est rattachée sans modifier ses enfants ni ses indicateurs.
          expect(fiches).toHaveLength(1);
          expect(await readValeurs()).toMatchObject([{ objectif: 0 }]);
        } else {
          expect(fiches).toContainEqual(
            expect.objectContaining({
              titre: 'Préparer les travaux',
              dateFin: expect.stringContaining('2028-06-30'),
            })
          );
          expect(await readValeurs()).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ objectif: 0 }),
              expect.objectContaining({
                resultat: 0,
                dateValeur: '2026-01-01',
              }),
              expect.objectContaining({
                objectif: 5,
                dateValeur: '2030-01-01',
              }),
            ])
          );
        }
        const calls = { grille: 0, mixte: 1, texte: 2, scan: 2 }[kind];
        expect((await readJob(jobId)).stats).toMatchObject({
          document: { kind: 'pdf', ocrPages: kind === 'scan' ? 1 : 0 },
          llm: { calls },
        });
        expect(complete).toHaveBeenCalledTimes(calls);
        if (kind === 'grille') {
          const suite = fiches.find(
            (fiche) => fiche.titre === 'Suite sur la même page'
          );
          assert(suite);
          expect(
            fiches.find(
              ({ titre }) => titre === 'Nouvelle fiche en haut de page'
            )?.description
          ).toContain('Description de la troisième fiche');
          expect(
            fiches
              .filter(({ parentId }) => parentId === suite.id)
              .map(({ titre }) => titre)
              .sort()
          ).toEqual(['Axe', "Intitulé de l'action", 'Pilotage']);
          expect(
            fiches
              .filter(({ parentId }) => parentId === null)
              .map(({ titre }) => titre)
              .sort()
          ).toEqual([
            'Action PDF synthétique',
            'Nouvelle fiche en haut de page',
            'Suite sur la même page',
          ]);
        }
        if (kind === 'scan')
          expect(fiches.map(({ titre }) => titre).sort()).toEqual([
            'Action PDF synthétique',
            'Préparer les travaux',
          ]);
        if (kind === 'mixte') {
          const { fragments } = JSON.parse(complete.mock.calls[0][0].prompt);
          expect(fragments[0].text).toBe('Indicateurs de suivi');
        }
        if (!existing) {
          const indicateurs = await db.db
            .select({
              titre: indicateurDefinitionTable.titre,
              unite: indicateurDefinitionTable.unite,
            })
            .from(indicateurDefinitionTable)
            .where(
              eq(indicateurDefinitionTable.collectiviteId, collectiviteId())
            );
          expect(indicateurs).toContainEqual({
            titre: 'Bâtiments rénovés',
            unite: 'nb',
          });
        }
      }
    );

    test.each(['ocr_failed', 'scanned_too_long'] as const)(
      'signale la cause de lecture PDF %s sans créer de plan',
      async (kind) => {
        llm.capabilities.ocr = true;
        vi.mocked(llm.complete).mockResolvedValue(
          failure({ kind: 'truncated' })
        );
        const jpeg = await sharp({
          create: { width: 10, height: 10, channels: 3, background: 'black' },
        })
          .jpeg()
          .toBuffer();
        const buffer = buildTestPdf(
          Array.from({ length: kind === 'ocr_failed' ? 1 : 61 }, () => ({
            kind: 'image' as const,
            jpeg,
            width: 10,
            height: 10,
          }))
        );
        const jobId = await enqueue({
          buffer,
          filename: 'scan.pdf',
          mimeType: 'application/pdf',
        });
        await worker.generate(jobId);
        expect(await status(jobId)).toMatchObject({
          status: 'failed',
          report: {
            issues: [
              expect.objectContaining({
                code: `ELECTRIFICATION_DOCUMENT_${kind.toUpperCase()}`,
                message: expect.stringContaining(
                  kind === 'ocr_failed'
                    ? 'pages scannées impossible'
                    : '61 pages'
                ),
              }),
            ],
          },
        });
        expect(await readAxes()).toEqual([]);
        expect(await readFiches()).toEqual([]);
        expect(llm.complete).toHaveBeenCalledTimes(
          kind === 'ocr_failed' ? 2 : 0
        );
      }
    );

    test('importe sans liste publiée en mode super-admin, avec les flags fermés et un catalogue valide', async () => {
      laureats.laureats = [];
      vi.spyOn(data, 'getLaureats').mockResolvedValue(
        failure('DATA_UNAVAILABLE')
      );
      const requester = getAuthUserFromUserCredentials(support.user);
      const isProfileAvailable = async (requester: ReturnType<typeof user>) => {
        const { profiles } = await router
          .createCaller({ user: requester })
          .plans.aiImport.getAiImportCapabilities({
            collectiviteId: collectiviteId(),
          });
        return profiles.find(
          ({ profile }) => profile === AiPlanImportProfileEnum.ELECTRIFICATION
        )?.available;
      };
      expect(await isProfileAvailable(user())).toBe(false);
      expect(await isProfileAvailable(requester)).toBe(true);
      flagsEnabled = false;
      expect(await isProfileAvailable(requester)).toBe(true);

      vi.spyOn(data, 'getCatalogue').mockResolvedValueOnce(
        failure('DATA_UNAVAILABLE')
      );
      expect(await isProfileAvailable(requester)).toBe(false);

      const jobId = await enqueue({}, requester);
      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
      });
      expect((await readJob(jobId)).options.eligibility).toMatchObject({
        eligible: true,
        laureatReference: null,
        provenance: {
          role: PlatformRole.SUPER_ADMIN,
          checkedAt: expect.any(String),
        },
      });
      expect(laureats.laureats).toEqual([]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test("sans liste publiée, retire l'exception si le mode super-admin est désactivé après admission", async () => {
      vi.spyOn(data, 'getLaureats').mockResolvedValue(
        failure('DATA_UNAVAILABLE')
      );
      const requester = getAuthUserFromUserCredentials(support.user);
      const caller = router.createCaller({ user: requester });
      const jobId = await enqueue({}, requester);
      await caller.users.authorizations.toggleSuperAdminRole({
        isEnabled: false,
      });
      try {
        await worker.generate(jobId);

        expect(await readJob(jobId)).toMatchObject({
          status: 'failed',
          createdPlanId: null,
        });
        expect(await readAxes()).toEqual([]);
        expect(await readFiches()).toEqual([]);
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
      } finally {
        await caller.users.authorizations.toggleSuperAdminRole({
          isEnabled: true,
        });
      }
    });

    test.each([true, false])(
      'reprend le calendrier inversé après correction ou report, sans relire le fichier (report %s)',
      async (defer) => {
        const first = catalogue.engagements[0];
        first.libellesAnnexe = [first.libelleSource];
        first.libelleSource = 'Formulation publiée dans le catalogue';
        const jobId = await enqueue({
          fields: {
            'Date de début prévisionnelle': '01/02/2027',
            'Date de fin prévisionnelle': '31/12/2026',
          },
        });
        await worker.generate(jobId);
        const paused = await status(jobId);
        expect(paused).toMatchObject({
          status: 'awaiting_answer',
          createdPlanId: null,
        });
        expect(await readFiches()).toHaveLength(0);
        const doubt = paused.question?.doubts[0];
        assert(doubt?.kind === 'document-corrections');
        expect(doubt.items).toMatchObject([
          { kind: 'dates', start: '2027-02-01', end: '2026-12-31' },
        ]);
        const api = router.createCaller({ user: user() }).plans.aiImport;
        const dates = defer ? null : { start: '2027-02-01', end: '2030-12-31' };
        const submit = (id: string) =>
          api.answerAiImportQuestion({
            jobId,
            choices: [
              {
                kind: 'document-corrections',
                answers: [{ kind: 'dates', id, dates }],
              },
            ],
          });
        const download = vi.spyOn(storage, 'downloadDocument');
        await expect(submit('autre-fiche')).rejects.toThrow();
        await submit(doubt.items[0].id);
        await worker.generate(jobId);
        expect(download).not.toHaveBeenCalled();
        expect(await status(jobId)).toMatchObject({
          status: 'done',
          report: {
            issues: expect.arrayContaining([
              expect.objectContaining({
                code: defer
                  ? 'DEFERRED_ELECTRIFICATION_DATES'
                  : 'CORRECTED_ELECTRIFICATION_DATES',
              }),
              expect.objectContaining({
                code: 'ANNEXE_ELECTRIFICATION_ENGAGEMENT',
              }),
            ]),
          },
        });
        expect(await readFiches()).toContainEqual(
          expect.objectContaining({
            titre: 'Action synthétique',
            dateDebut: dates ? expect.stringContaining(dates.start) : null,
            dateFin: dates ? expect.stringContaining(dates.end) : null,
          })
        );
        expect(llm.complete).not.toHaveBeenCalled();
      }
    );

    test.each([true, false])(
      'interprète la cible avant confirmation, puis reprend sans rappeler le modèle (objectif chiffré %s)',
      async (chiffre) => {
        const engagement = catalogue.engagements.find(
          (e) => e.code === EngagementCode.SORTIE_FIOUL_LOGEMENTS_PRIVES
        );
        assert(engagement);
        const quote = engagement.libelleSource;
        engagement.libelleSource = 'Intitulé dans le catalogue';
        // Ce libellé est connu sur un autre axe, mais reste libre sur l'axe 1.
        const other = catalogue.engagements.find((e) => e.axeNumero === 2);
        assert(other);
        other.libellesAnnexe = [quote];
        const cible = chiffre
          ? 'Atteindre 42 % en 2030'
          : 'Selon les études à venir';
        vi.mocked(llm.complete)
          .mockResolvedValueOnce(
            success({
              completed: true,
              text: JSON.stringify({
                quote,
                action: 'uncertain',
                objectives: 'compatible',
                code: null,
              }),
              usage: emptyTokenUsage(),
            })
          )
          .mockResolvedValueOnce(
            success({
              completed: true,
              text: JSON.stringify(
                chiffre
                  ? {
                      status: 'extracted',
                      values: [
                        {
                          key: 'principale',
                          numberId: 0,
                          yearId: 1,
                          unit: '%',
                          quote: cible,
                        },
                      ],
                      rejection: null,
                    }
                  : {
                      status: 'unresolved',
                      values: [],
                      rejection: { reason: 'condition', quote: cible },
                    }
              ),
              usage: emptyTokenUsage(),
            })
          )
          .mockResolvedValueOnce(
            success({
              completed: true,
              text: JSON.stringify({
                quote: 'Énergie économisée',
                value: null,
              }),
              usage: emptyTokenUsage(),
            })
          );
        const jobId = await enqueue({
          engagements: [{ libelle: quote, cible }],
          indicateurs: [
            {
              titre: 'Énergie économisée',
              resultat: '32 (2026)',
              objectif: '480',
            },
          ],
        });
        await worker.generate(jobId);
        const paused = await status(jobId);
        const question = paused.question?.doubts[0];
        assert(
          question?.kind === 'document-corrections',
          JSON.stringify(paused)
        );
        expect(question.items.map((item) => item.kind)).toEqual([
          'selection',
          'unit',
        ]);
        const submit = (value: string) =>
          router
            .createCaller({ user: user() })
            .plans.aiImport.answerAiImportQuestion({
              jobId,
              choices: [
                {
                  kind: 'document-corrections',
                  answers: [
                    { kind: 'selection', id: question.items[0].id, value },
                    { kind: 'unit', id: question.items[1].id, value: 'MWh' },
                  ],
                },
              ],
            });
        await expect(submit('hors-catalogue')).rejects.toThrow();
        await submit(engagement.code);
        await worker.generate(jobId);
        const done = await status(jobId);
        expect(done.status).toBe('done');
        if (chiffre)
          expect(await readValeurs()).toContainEqual(
            expect.objectContaining({ objectif: 42 })
          );
        else
          expect(
            done.report.issues.filter(
              (i) => i.code === 'OMITTED_ELECTRIFICATION_TARGET'
            )
          ).toHaveLength(1);
        const valeurs = await db.db
          .select({
            titre: indicateurDefinitionTable.titre,
            unite: indicateurDefinitionTable.unite,
            resultat: indicateurValeurTable.resultat,
          })
          .from(indicateurValeurTable)
          .innerJoin(
            indicateurDefinitionTable,
            eq(indicateurValeurTable.indicateurId, indicateurDefinitionTable.id)
          )
          .where(eq(indicateurValeurTable.collectiviteId, collectiviteId()));
        expect(valeurs).toContainEqual({
          titre: 'Énergie économisée',
          unite: 'MWh',
          resultat: 32,
        });
        expect(llm.complete).toHaveBeenCalledTimes(3);
      }
    );

    test.each([
      ['contradiction', null],
      ['extracted', null],
      ['source_contradiction', 'CONTRADICTORY_ELECTRIFICATION_VALUE'],
      ['instruction', 'INSTRUCTIONS_IN_ELECTRIFICATION_VALUE'],
    ] as const)(
      "distingue une cible incompatible d'une erreur dans la cellule (%s)",
      async (reason, error) => {
        const [fioul, gaz] = catalogue.engagements;
        const libelle = fioul.libelleSource;
        fioul.libelleSource = 'Fioul';
        fioul.cibles[0].uniteImport = 'MWh';
        fioul.cibles[0].reglesImport.unites = [];
        const cible = 'Atteindre 42 % en 2030';
        const completion = (data: unknown) =>
          success({
            completed: true,
            text: JSON.stringify(data),
            usage: emptyTokenUsage(),
          });
        const extracted = completion({
          status: 'extracted',
          values: [
            {
              key: 'principale',
              numberId: 0,
              yearId: 1,
              unit: '%',
              quote: cible,
            },
          ],
          rejection: null,
        });
        vi.mocked(llm.complete)
          .mockResolvedValueOnce(
            completion({
              quote: libelle,
              action: 'uncertain',
              objectives: 'compatible',
              code: null,
            })
          )
          .mockResolvedValueOnce(
            reason === 'extracted'
              ? extracted
              : completion({
                  status: 'unresolved',
                  values: [],
                  rejection: { reason, quote: cible },
                })
          )
          .mockResolvedValueOnce(extracted);
        const jobId = await enqueue({ engagements: [{ libelle, cible }] });
        await worker.generate(jobId);
        const state = await status(jobId);
        if (error) {
          expect(state).toMatchObject({
            status: 'failed',
            report: { issues: [{ code: error }] },
          });
        } else {
          expect(state.question?.doubts).toMatchObject([
            {
              kind: 'document-corrections',
              items: [{ options: [{ value: gaz.code }] }],
            },
          ]);
        }
      }
    );

    test.each([true, false])(
      'vérifie la possibilité de sélectionner deux engagements distincts avant la pause (possible %s)',
      async (possible) => {
        const [fioul, gaz] = catalogue.engagements;
        const engagements = [
          { libelle: fioul.libelleSource, cible: possible ? '10 %' : '25 %' },
          { libelle: gaz.libelleSource, cible: '30 %' },
        ];
        fioul.libelleSource = 'Fioul';
        gaz.libelleSource = 'Gaz';
        gaz.cibles[0].reglesImport.maximum = 20;
        vi.mocked(llm.complete).mockResolvedValue(
          failure({ kind: 'unsupported', feature: 'tools' })
        );
        const jobId = await enqueue({ engagements });
        await worker.generate(jobId);
        const state = await status(jobId);
        if (possible) {
          expect(state.question?.doubts).toMatchObject([
            {
              kind: 'document-corrections',
              items: [
                { options: [{ value: gaz.code }] },
                { options: [{ value: fioul.code }] },
              ],
            },
          ]);
        } else {
          expect(state).toMatchObject({
            status: 'failed',
            report: {
              issues: [{ code: 'CONFLICTING_ELECTRIFICATION_ENGAGEMENTS' }],
            },
          });
        }
        expect(await readFiches()).toHaveLength(0);
      }
    );

    test('importe les engagements sans cible et leurs compléments en signalant le rapprochement à vérifier dans le compte rendu', async () => {
      Object.assign(catalogue, structuredClone(electrificationConfig));
      const engagement = catalogue.engagements.find(
        ({ code }) => code === EngagementCode.DECOMMISSIONNEMENT_RESEAU_GAZ
      );
      assert(engagement);
      engagement.libelleSource = engagement.libelleSource.replace(
        'certaines portions',
        'la totalité'
      );
      vi.mocked(llm.complete).mockResolvedValueOnce({
        success: true,
        data: {
          completed: true,
          text: JSON.stringify({
            action: 'same-outcome',
            objectives: 'compatible',
            code: engagement.code,
            quote: qualitativeEngagements[0].libelle,
          }),
          usage: emptyTokenUsage(),
        },
      });
      vi.mocked(llm.complete).mockResolvedValueOnce({
        success: true,
        data: {
          completed: true,
          text: JSON.stringify({
            status: 'retained',
            values: [],
            quote: 'Site identifié',
            rejection: null,
          }),
          usage: emptyTokenUsage(),
        },
      });
      const jobId = await enqueue({
        engagements: qualitativeEngagements.map((engagement, index) => ({
          ...engagement,
          cible: index === 1 ? 'Site identifié' : '',
        })),
        fields: {
          'Sous-axe (facultatif)': '1.4',
          'Date de début prévisionnelle': '31/02/2026',
          'Date de fin prévisionnelle': 'T1 2027',
          "État d'avancement au moment de la signature":
            'Soumis au prochain conseil',
          "Code de l'action de référence ou URL de l'action (facultatif)":
            '1.4.1',
        },
      });

      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
        report: {
          issues: expect.arrayContaining([
            expect.objectContaining({
              code: 'INTERPRETED_ELECTRIFICATION_ENGAGEMENT',
              kind: 'warning',
              message: expect.stringContaining(engagement.libelleSource),
            }),
            expect.objectContaining({
              code: 'OMITTED_ELECTRIFICATION_STATUS',
              kind: 'warning',
              message: expect.stringContaining('Soumis au prochain conseil'),
            }),
          ]),
        },
      });
      const fiches = await readFiches();
      expect(fiches).toHaveLength(6);
      expect(
        fiches.find(
          ({ referenceCode }) =>
            referenceCode === EngagementCode.SITE_RECHARGE_POIDS_LOURDS
        )?.description
      ).toContain('Site identifié');
      expect((await status(jobId)).report.issues).toContainEqual(
        expect.objectContaining({
          code: 'OMITTED_ELECTRIFICATION_DATE',
          kind: 'warning',
        })
      );
      expect(fiches).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            referenceKind: 'action',
            referenceCode: '1.4.1',
            titre: 'Action synthétique',
            dateFin: expect.stringContaining('2027-03-31'),
          }),
          ...[
            EngagementCode.DECOMMISSIONNEMENT_RESEAU_GAZ,
            EngagementCode.SITE_RECHARGE_POIDS_LOURDS,
          ].map((code) =>
            expect.objectContaining({
              referenceKind: 'engagement',
              referenceCode: code,
            })
          ),
          ...[
            'sous-action-test-1',
            'sous-action-test-2',
            'sous-action-test-3',
          ].map((code) =>
            expect.objectContaining({
              referenceKind: 'sous_action',
              referenceCode: code,
              referenceParentCode: '1.4.1',
            })
          ),
        ])
      );
      expect(await readValeurs()).toEqual([]);
      expect(llm.complete).toHaveBeenCalledTimes(2);
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('signale les axes sans numéro dans le compte rendu et les crée séparément du catalogue', async () => {
      const axeTitre = catalogue.axes[0].titre;
      const jobId = await enqueue({
        fields: { Axe: axeTitre, 'Sous-axe (facultatif)': 'Priorité locale' },
      });

      await worker.generate(jobId);

      const done = await status(jobId);
      expect(done).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
        report: {
          issues: [
            {
              kind: 'warning',
              code: 'FREE_ELECTRIFICATION_AXIS',
              location: `Action "Action synthétique" > Axe "${axeTitre}"`,
              message: expect.stringContaining(axeTitre),
            },
            {
              kind: 'warning',
              code: 'FREE_ELECTRIFICATION_SUB_AXIS',
              location:
                'Action "Action synthétique" > Sous-axe "Priorité locale"',
              message: expect.stringContaining('Priorité locale'),
            },
          ],
        },
      });
      const axes = await readAxes();
      const freeAxe = axes.find(({ nom }) => nom === axeTitre);
      expect(freeAxe).toMatchObject({
        parent: done.createdPlanId,
        referenceCode: null,
      });
      expect(axes.find(({ nom }) => nom === 'Priorité locale')).toMatchObject({
        parent: freeAxe?.id,
        referenceCode: null,
      });
      expect(
        axes.filter(({ referenceCode }) => referenceCode !== null)
      ).toHaveLength(1);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test("ne propose pas de reprendre le même document quand les codes d'indicateurs sont inconnus", async () => {
      const codes = ['8.3.1', '8.3.2', '5.4.1'];
      const jobId = await enqueue({
        indicateurs: codes.map((reference) => ({
          reference,
          titre: 'Indicateur ' + reference,
          resultat: '0 (2025)',
        })),
      });
      await worker.generate(jobId);
      const failed = await status(jobId);
      expect(failed).toMatchObject({
        status: 'failed',
        resumable: false,
        createdPlanId: null,
      });
      expect(
        failed.report.issues.filter(
          ({ code }) => code === 'UNKNOWN_INDICATEUR_REFERENCE'
        )
      ).toHaveLength(codes.length);
      expect((await readJob(jobId)).checkpoint).not.toBeNull();
      queue.add.mockClear();
      await expect(
        router
          .createCaller({ user: getAuthUserFromUserCredentials(support.user) })
          .plans.aiImport.resumeAiImport({ jobId })
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(queue.add).not.toHaveBeenCalled();
      expect(await readAxes()).toEqual([]);
      expect(await readFiches()).toEqual([]);
      expect(llm.complete).not.toHaveBeenCalled();
    });

    test.each([
      {
        reference: 'complément indicateur automatique',
        issue: 'FICHES_CONFIG_UNAVAILABLE',
      },
      {
        reference: 'cible de l’engagement sélectionné',
        issue: 'UNVALIDATED_ENGAGEMENT_INDICATEUR',
      },
    ])(
      'refuse le $reference en attente sans créer le plan, les fiches ou les valeurs',
      async ({ issue }) => {
        Object.assign(catalogue, structuredClone(electrificationConfig));
        const pendingEngagement = issue === 'UNVALIDATED_ENGAGEMENT_INDICATEUR';
        if (pendingEngagement) {
          // Une définition TeT existe, mais sa correspondance reste à valider.
          catalogue.engagements[0].cibles[0].identifiantReferentiel =
            validatedCatalogue.engagements[0].cibles[0].identifiantReferentiel;
        }
        const jobId = await enqueue({
          engagements: pendingEngagement ? undefined : qualitativeEngagements,
          fields: {
            'Sous-axe (facultatif)': pendingEngagement ? '1.4' : '1.1',
            "Code de l'action de référence ou URL de l'action (facultatif)":
              pendingEngagement ? '1.4.1' : '1.1.2',
          },
        });

        await worker.generate(jobId);

        expect(await status(jobId)).toMatchObject({
          status: 'failed',
          createdPlanId: null,
          report: {
            issues: expect.arrayContaining([
              expect.objectContaining({
                kind: 'configuration-error',
                code: issue,
              }),
            ]),
          },
        });
        expect(await readAxes()).toEqual([]);
        expect(await readFiches()).toEqual([]);
        expect(await readValeurs()).toEqual([]);
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
      }
    );

    test.each([
      {
        name: 'année de référence du résultat numérique',
        document: {
          indicateurs: [
            { titre: 'Nombre de bâtiments rénovés', resultat: '12' },
          ],
        },
        code: 'MISSING_INDICATEUR_YEAR',
        location:
          'Action "Action synthétique" > Axe "1" > Indicateur "Nombre de bâtiments rénovés" > Valeur de résultat (avec son année de référence)',
      },
      {
        name: 'année de référence du résultat oui/non',
        document: {
          indicateurs: [{ titre: 'Étude réalisée (oui/non)', resultat: 'Oui' }],
        },
        code: 'MISSING_INDICATEUR_YEAR',
        location:
          'Action "Action synthétique" > Axe "1" > Indicateur "Étude réalisée (oui/non)" > Valeur de résultat (avec son année de référence)',
      },
    ])(
      'identifie le champ à corriger : $name, sans création ni appel IA',
      async ({ document, code, location }) => {
        const jobId = await enqueue(document);

        await worker.generate(jobId);

        const failed = await status(jobId);
        expect(failed).toMatchObject({
          status: 'failed',
          createdPlanId: null,
          report: { issues: [{ kind: 'document-error', code, location }] },
        });
        const capture = vi.mocked(app.get(TrackingService).capture);
        const failureEvents = capture.mock.calls
          .map(([event]) => event)
          .filter(({ event }) => event === 'plans:import-ia:failed');
        expect(failureEvents).toHaveLength(1);
        expect(failureEvents[0]).toMatchObject({
          properties: {
            jobId,
            profile: AiPlanImportProfileEnum.ELECTRIFICATION,
            catalogueVersion: catalogue.version,
            issueKinds: 'document-error',
          },
          groups: { collectivite: String(collectiviteId()) },
        });
        expect(failureEvents[0].properties).not.toHaveProperty('error');
        expect(JSON.stringify(failureEvents)).not.toContain(
          failed.report.issues[0].message
        );
        if (code === 'MISSING_INDICATEUR_YEAR') {
          expect(failed.report.issues[0].message).toContain(
            "L'année de référence de cette valeur est absente"
          );
        }
        expect(await readAxes()).toEqual([]);
        expect(await readFiches()).toEqual([]);
        expect(await readValeurs()).toEqual([]);
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
      }
    );

    test.each([
      {
        kind: 'action',
        path: 'actions/2/details',
        location:
          'Action "Action synthétique" > Code de l\'action de référence ou URL de l\'action (facultatif)',
      },
      {
        kind: 'indicateur',
        path: 'indicateurs/perso/2',
        location:
          'Action "Action synthétique" > Indicateur "Consommation (unité : MWh)" > Code ou URL de l\'indicateur (facultatif)',
      },
    ])(
      "localise le lien d'un autre environnement dans le rapport : $kind",
      async ({ kind, path, location }) => {
        const reference = `https://preprod-app.territoiresentransitions.fr/collectivite/${collectiviteId()}/${path}`;
        const jobId = await enqueue(
          kind === 'action'
            ? {
                fields: {
                  "Code de l'action de référence ou URL de l'action (facultatif)":
                    reference,
                },
              }
            : {
                indicateurs: [
                  {
                    reference,
                    titre: 'Consommation (unité : MWh)',
                    resultat: '1 MWh (2025)',
                  },
                ],
              }
        );

        await worker.generate(jobId);

        expect(await status(jobId)).toMatchObject({
          status: 'failed',
          createdPlanId: null,
          report: {
            issues: [
              {
                kind: 'document-error',
                code: 'IMPORT_REFERENCE_ORIGIN_MISMATCH',
                location,
                message: expect.stringContaining(reference),
              },
            ],
          },
        });
        expect(await readAxes()).toEqual([]);
        expect(await readFiches()).toEqual([]);
        expect(await readValeurs()).toEqual([]);
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
        expect(
          JSON.stringify(vi.mocked(app.get(TrackingService).capture).mock.calls)
        ).not.toContain(reference);
      }
    );

    test('résout le code de l’action et crée ses sous-actions et documents malgré une aide sans URL', async () => {
      catalogue.fiches.actions = [
        {
          code: '6.1.1',
          validation: 'validated',
          axeNumero: 6,
          sousAxeNumero: null,
          champs: { titre: 'Inventaire des bornes' },
          sousActions: [
            {
              code: 'inventaire-existant',
              champs: { titre: 'Recenser les bornes existantes' },
            },
          ],
          indicateurCodes: [],
          aides: [
            { titre: 'ChargeFrance', url: null },
            { titre: 'Aide liée', url: 'https://example.org/recharge' },
          ],
        },
      ];
      const jobId = await enqueue({
        cibleRecharge: '40 bornes dont 10 rapides',
        fields: {
          Axe: '6',
          "Code de l'action de référence ou URL de l'action (facultatif)":
            '6.1.1',
        },
      });

      await worker.generate(jobId);

      const done = await status(jobId);
      expect(done, JSON.stringify(done.report)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
      });
      expect(done.report.issues).not.toContainEqual(
        expect.objectContaining({ kind: 'warning' })
      );
      const fiches = await readFiches();
      const action = fiches.find(
        ({ referenceCode }) => referenceCode === '6.1.1'
      );
      assert(action);
      expect(fiches).toContainEqual(
        expect.objectContaining({
          parentId: action.id,
          titre: 'Recenser les bornes existantes',
        })
      );
      const documents = await db.db
        .select()
        .from(annexeTable)
        .where(eq(annexeTable.ficheId, action.id));
      expect(documents).toMatchObject([
        { titre: 'Aide liée', url: 'https://example.org/recharge' },
      ]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('expose un message lisible et un diagnostic stable quand le document source a disparu', async () => {
      const jobId = await enqueue();
      const job = await readJob(jobId);
      await storage.removeDocument({
        bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
        key: job.sourcePath,
      });

      vi.spyOn(
        app.get(NotifyPlanImportService),
        'notifyImportFailed'
      ).mockRejectedValue(new Error('Notification indisponible'));
      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
        error: 'Document source illisible depuis le stockage',
        report: {
          issues: [
            {
              kind: 'processing-error',
              code: 'SOURCE_UNREADABLE',
              message: 'Document source illisible depuis le stockage',
            },
          ],
        },
      });
      expect(await readAxes()).toEqual([]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('situe un sous-axe inconnu dans son action et précise comment le corriger', async () => {
      const jobId = await enqueue({
        fields: { 'Sous-axe (facultatif)': '1.999 Quartier' },
      });

      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
        report: {
          issues: [
            expect.objectContaining({
              code: 'UNKNOWN_SUB_AXIS',
              location:
                'Action "Action synthétique" > Sous-axe "1.999 - Quartier"',
              message: expect.stringContaining('Vérifiez le champ Sous-axe'),
            }),
          ],
        },
      });
      const notifications = () =>
        db.db
          .select()
          .from(notificationTable)
          .where(
            and(
              eq(notificationTable.entityId, jobId),
              eq(
                notificationTable.notifiedOn,
                NotifiedOnEnum['PLANS.AI_IMPORT.FAILED']
              )
            )
          );
      const pending = await notifications();
      expect(pending).toHaveLength(1);
      const notification = pending[0];
      expect(notification).toMatchObject({
        sendTo: user().id,
        status: 'pending',
        notificationData: {
          jobId,
          collectiviteId: collectiviteId(),
          planName: 'Plan Électrification synthétique',
        },
      });
      const content = await app
        .get(NotifyPlanImportService)
        .getFailedNotificationContent(notification);
      assert(content.success);
      expect(content.data.sendToEmail).toBe(fixture.user.email);
      expect(await render(content.data.content)).toContain(
        `/collectivite/${collectiviteId()}/plans/imports?importJobId=${jobId}`
      );
      // Le callback terminal du worker peut arriver après le traitement de l'erreur.
      await worker.recordTerminalFailure(jobId, 'Callback terminal répété');
      expect(await notifications()).toHaveLength(1);
      expect(await readAxes()).toEqual([]);
      expect(await readFiches()).toEqual([]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('crée le plan et le lien trimestriel sans importer les valeurs annuelles ni modifier les données existantes', async () => {
      const [definition] = await db.db
        .insert(indicateurDefinitionTable)
        .values({
          identifiantReferentiel: `full-flow-trimestriel-${randomUUID()}`,
          titre: 'Ménages accompagnés',
          unite: 'nb',
          periodicite: 'trimestrielle',
        })
        .returning();
      definitions.push(definition.id);
      catalogue.fiches.indicateurs = [
        {
          code: 'test-trimestriel',
          type: 'quantitatif',
          validation: 'validated',
          identifiantReferentiel: definition.identifiantReferentiel,
          unite: definition.unite,
          periodicite: definition.periodicite,
        },
      ];
      const [existing] = await db.db
        .insert(indicateurValeurTable)
        .values({
          collectiviteId: collectiviteId(),
          indicateurId: definition.id,
          periodicite: 'trimestrielle',
          dateValeur: '2026-01-01',
          resultat: 7,
          objectif: 9,
        })
        .returning();
      const jobId = await enqueue({
        engagements: [],
        indicateurs: [
          {
            reference: 'test-trimestriel',
            titre: 'Ménages accompagnés (nb)',
            resultat: '120 (2026)',
            objectif: '200 (2030)',
          },
          {
            titre: 'Bâtiments rénovés (unité : nb)',
            resultat: '3 (2026)',
            objectif: '5 (2030)',
          },
        ],
      });

      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
        report: {
          issues: expect.arrayContaining([
            expect.objectContaining({
              code: 'INCOMPATIBLE_INDICATEUR_VALUES_IGNORED',
              kind: 'warning',
              location: expect.stringContaining('Ménages accompagnés'),
              message: expect.stringMatching(
                /trimestrielle.*annuelle.*n'ont pas été importés/
              ),
            }),
          ]),
        },
      });
      const [fiche] = await readFiches();
      const links = await db.db
        .select()
        .from(ficheActionIndicateurTable)
        .where(eq(ficheActionIndicateurTable.ficheId, fiche.id));
      expect(links).toHaveLength(2);
      expect(links).toContainEqual(
        expect.objectContaining({ indicateurId: definition.id })
      );
      const values = await readValeurs();
      expect(
        values.filter(({ indicateurId }) => indicateurId === definition.id)
      ).toEqual([existing]);
      expect(
        values.filter(({ indicateurId }) => indicateurId !== definition.id)
      ).toEqual([
        expect.objectContaining({
          resultat: 3,
          objectif: null,
          dateValeur: '2026-01-01',
        }),
        expect.objectContaining({
          resultat: null,
          objectif: 5,
          dateValeur: '2030-01-01',
        }),
      ]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('crée le plan après admission malgré la fermeture des flags, conserve le compte rendu et ne crée aucun doublon', async () => {
      const jobId = await enqueue({ cibleGaz: '' });
      expect(await readAxes()).toEqual([]);
      expect(await readJob(jobId)).toMatchObject({
        status: 'pending',
        createdPlanId: null,
        stepStates: {
          reading: 'pending',
          extraction: 'pending',
          scouting: 'skipped',
          hierarchy: 'skipped',
          scoring: 'skipped',
          consolidation: 'skipped',
          enrichment: 'skipped',
          secteurs: 'skipped',
          qualitativeReview: 'skipped',
        },
      });
      flagsEnabled = false;
      let committedAtNotification = false;
      const notification = vi
        .mocked(app.get(NotifyPlanImportService).notifyPlanImported)
        .mockImplementation(async ({ planId }) => {
          const job = await readJob(jobId);
          committedAtNotification =
            job.status === 'done' &&
            job.createdPlanId === planId &&
            (await readAxes()).some(({ id }) => id === planId);
          return failure('DATABASE_ERROR');
        });

      await worker.generate(jobId);

      const done = await status(jobId);
      expect(done).toMatchObject({
        status: 'done',
        profile: AiPlanImportProfileEnum.ELECTRIFICATION,
        resumable: false,
        error: null,
        createdPlanId: expect.any(Number),
        report: {
          issues: expect.arrayContaining([
            expect.objectContaining({
              kind: 'warning',
              location: expect.any(String),
            }),
          ]),
        },
      });
      const plan = (await readAxes()).find(({ parent }) => parent === null);
      expect(plan).toMatchObject({
        id: done.createdPlanId,
        typeId,
        status: PlanStatusEnum.ACTIVE,
        source: 'import_ia',
        verifiedAt: null,
        verifiedBy: null,
      });
      assert(plan?.indicateurSourceMetadonneeId);
      const [metadata] = await db.db
        .select()
        .from(indicateurSourceMetadonneeTable)
        .where(
          eq(
            indicateurSourceMetadonneeTable.id,
            plan.indicateurSourceMetadonneeId
          )
        );
      expect(metadata).toMatchObject({
        nomDonnees: 'Engagement pris dans votre convention',
      });
      expect(await readFiches()).toHaveLength(1);
      expect(await readValeurs()).toMatchObject([
        {
          objectif: 0,
          resultat: null,
          metadonneeId: plan?.indicateurSourceMetadonneeId,
        },
      ]);
      expect(notification).toHaveBeenCalledOnce();
      expect(committedAtNotification).toBe(true);
      const capture = vi.mocked(app.get(TrackingService).capture);
      for (const event of [
        'plans:import-ia:started',
        'plans:import-ia:succeeded',
      ]) {
        expect(capture).toHaveBeenCalledWith({
          distinctId: user().id,
          event,
          properties: expect.objectContaining({
            jobId,
            origine: 'page',
            profile: AiPlanImportProfileEnum.ELECTRIFICATION,
            catalogueVersion: catalogue.version,
            attempt: 0,
          }),
          groups: { collectivite: String(collectiviteId()) },
        });
      }
      expect(capture).toHaveBeenCalledWith({
        distinctId: user().id,
        event: 'plans:import-ia:step_done',
        properties: expect.objectContaining({
          jobId,
          origine: 'page',
          profile: AiPlanImportProfileEnum.ELECTRIFICATION,
          catalogueVersion: catalogue.version,
          step: 'persistence',
          status: 'ok',
        }),
        groups: { collectivite: String(collectiviteId()) },
      });
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
      const before = await readAxes();

      expect((await worker.generate(jobId)).success).toBe(false);
      await repository.purgeFailedCheckpoints(collectiviteId());

      expect(await readAxes()).toEqual(before);
      expect((await status(jobId)).report).toEqual(done.report);
      expect(notification).toHaveBeenCalledOnce();
      const succeeded = capture.mock.calls
        .map(([event]) => event)
        .filter(({ event }) => event === 'plans:import-ia:succeeded');
      expect(succeeded).toHaveLength(1);
      expect(succeeded[0].properties).toMatchObject({
        planId: done.createdPlanId,
        llmCalls: 0,
      });
      for (const [event] of capture.mock.calls) {
        expect(event.properties).not.toHaveProperty('planName');
        expect(event.properties).not.toHaveProperty('instructions');
      }
    });

    test.each([
      { metrics: 'conservées', missingMetrics: false },
      { metrics: 'perdues après le checkpoint', missingMetrics: true },
    ])(
      'reprend avec la publication admise sans source ni nouvel appel IA, avec les métriques $metrics',
      async ({ missingMetrics }) => {
        const complete = vi.mocked(llm.complete).mockResolvedValue({
          success: true,
          data: {
            completed: true,
            text: JSON.stringify({
              status: 'extracted',
              rejection: null,
              values: [
                {
                  key: 'rapides',
                  numberId: 0,
                  unit: null,
                  yearId: null,
                  quote: '20 bornes rapides',
                },
                {
                  key: 'total',
                  numberId: 1,
                  unit: null,
                  yearId: null,
                  quote: 'un total de 100',
                },
              ],
            }),
            usage: {
              promptTokens: 12,
              cachedTokens: 0,
              candidatesTokens: 8,
              thoughtsTokens: 0,
              totalTokens: 20,
            },
          },
        });
        catalogue.fiches = {
          actions: [
            {
              code: 'action-publiee',
              validation: 'validated',
              axeNumero: 1,
              sousAxeNumero: null,
              champs: { titre: 'Action disponible' },
              aides: [],
              sousActions: [],
              indicateurCodes: [],
            },
          ],
          indicateurs: [],
        };
        vi.spyOn(repository, 'markDone').mockResolvedValueOnce(
          failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR)
        );
        const jobId = await enqueue({
          fields: {
            "Code de l'action de référence ou URL de l'action (facultatif)":
              'action-publiee',
          },
          cibleRecharge: '20 bornes rapides sur un total de 100',
        });

        await worker.generate(jobId);

        expect(await readAxes()).toEqual([]);
        const failed = await status(jobId);
        expect(failed).toMatchObject({
          status: 'failed',
          createdPlanId: null,
          resumable: true,
          report: {
            issues: expect.arrayContaining([
              expect.objectContaining({
                kind: 'processing-error',
                code: 'ELECTRIFICATION_PERSISTENCE_FAILED',
              }),
            ]),
          },
        });
        const job = await readJob(jobId);
        expect(job.checkpoint).toMatchObject({
          profile: AiPlanImportProfileEnum.ELECTRIFICATION,
          tokens: { totalTokens: 20 },
          interpretations: [expect.any(Object)],
          sources: expect.arrayContaining([
            expect.objectContaining({
              location: expect.stringMatching(
                /^Tableau \d+, ligne \d+, cellule \d+$/
              ),
            }),
          ]),
        });
        expect(
          (
            await storage.downloadDocument({
              bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
              key: job.sourcePath,
            })
          ).success
        ).toBe(false);
        expect(complete).toHaveBeenCalledOnce();
        if (missingMetrics) {
          // Simule un arrêt après saveCheckpoint, avant l'enregistrement des métriques.
          await db.db
            .delete(aiPlanImportStepRunTable)
            .where(
              and(
                eq(aiPlanImportStepRunTable.jobId, jobId),
                eq(aiPlanImportStepRunTable.step, 'extraction')
              )
            );
          await db.db
            .update(aiPlanImportJobTable)
            .set({ stats: null })
            .where(eq(aiPlanImportJobTable.id, jobId));
        }
        data.catalogues.set(catalogue.version, structuredClone(catalogue));
        catalogue.version = `${catalogue.version}-next`;
        catalogue.fiches.actions = [];
        flagsEnabled = false;
        await router
          .createCaller({ user: getAuthUserFromUserCredentials(support.user) })
          .plans.aiImport.resumeAiImport({ jobId });

        await worker.generate(jobId);

        expect(await status(jobId)).toMatchObject({
          status: 'done',
          resumable: false,
          createdPlanId: expect.any(Number),
        });
        const capture = vi.mocked(app.get(TrackingService).capture);
        expect(capture).toHaveBeenCalledWith({
          distinctId: getAuthUserFromUserCredentials(support.user).id,
          event: 'plans:import-ia:resume_requested',
          properties: expect.objectContaining({
            jobId,
            origine: 'page',
            profile: AiPlanImportProfileEnum.ELECTRIFICATION,
            attempt: 0,
          }),
          groups: { collectivite: String(collectiviteId()) },
        });
        expect(capture).toHaveBeenCalledWith({
          distinctId: user().id,
          event: 'plans:import-ia:resumed',
          properties: expect.objectContaining({
            jobId,
            origine: 'page',
            profile: AiPlanImportProfileEnum.ELECTRIFICATION,
            attempt: 1,
          }),
          groups: { collectivite: String(collectiviteId()) },
        });
        expect(await readJob(jobId)).toMatchObject({
          attempt: 1,
          stats: {
            llm: {
              calls: missingMetrics ? 0 : 1,
              tokens: {
                promptTokens: 12,
                candidatesTokens: 8,
                totalTokens: 20,
              },
            },
          },
        });
        if (missingMetrics) {
          expect((await readJob(jobId)).stats?.llm.models).toEqual([]);
        }
        expect(await readFiches()).toHaveLength(1);
        expect(
          (await readValeurs())
            .map(({ objectif }) => objectif)
            .sort((a, b) => (a ?? 0) - (b ?? 0))
        ).toEqual([0, 20, 100]);
        expect(complete).toHaveBeenCalledOnce();
        expect(llm.chat).not.toHaveBeenCalled();
      }
    );

    test('annule plan, cibles et liens aux fiches existantes lorsque markDone échoue', async () => {
      const [existing] = await db.db
        .insert(ficheActionTable)
        .values({
          collectiviteId: collectiviteId(),
          titre: 'Action préexistante',
          description: 'À préserver',
        })
        .returning();
      const jobId = await enqueue({
        fields: {
          "Code de l'action de référence ou URL de l'action (facultatif)": `https://app.territoiresentransitions.fr/collectivite/${collectiviteId()}/plans/fiches/${
            existing.id
          }`,
        },
      });
      vi.spyOn(repository, 'markDone').mockResolvedValueOnce(
        failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR)
      );

      await worker.generate(jobId);

      expect(await readAxes()).toEqual([]);
      expect(await readValeurs()).toEqual([]);
      expect(await readFiches()).toEqual([existing]);
      expect(
        await db.db
          .select()
          .from(ficheActionAxeTable)
          .where(eq(ficheActionAxeTable.ficheId, existing.id))
      ).toEqual([]);
      expect(await status(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
        resumable: true,
      });
      expect(
        app.get(NotifyPlanImportService).notifyPlanImported
      ).not.toHaveBeenCalled();
      expect(
        app.get(ImportPlanService).notifyCreatedFiches
      ).not.toHaveBeenCalled();
    });

    test.each(['absent', 'différent'])(
      'refuse la reprise quand le type enregistré est %s, sans modifier le job ni le remettre en file',
      async (type) => {
        const jobId = await enqueue();
        const admitted = await readJob(jobId);
        await db.db
          .update(aiPlanImportJobTable)
          .set({
            status: 'failed',
            options: {
              ...admitted.options,
              planType: type === 'absent' ? undefined : typeId + 100000,
            },
          })
          .where(eq(aiPlanImportJobTable.id, jobId));
        const before = await readJob(jobId);
        queue.add.mockClear();

        await expect(
          router
            .createCaller({
              user: getAuthUserFromUserCredentials(support.user),
            })
            .plans.aiImport.resumeAiImport({ jobId })
        ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

        expect(await readJob(jobId)).toEqual(before);
        expect(await readAxes()).toEqual([]);
        expect(queue.add).not.toHaveBeenCalled();
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
      }
    );

    test.each(['catalogue indisponible', 'lauréat retiré'])(
      'refuse la reprise avant remise en file : %s',
      async (cause) => {
        const jobId = await enqueue({
          fields: {
            "Code de l'action de référence ou URL de l'action (facultatif)":
              'action-inconnue',
          },
        });
        await worker.generate(jobId);
        const before = await readJob(jobId);
        assert(before.checkpoint);
        if (cause === 'catalogue indisponible') {
          catalogue.version = `${catalogue.version}-next`;
        } else {
          laureats.laureats = [];
        }
        queue.add.mockClear();

        await expect(
          router
            .createCaller({
              user: getAuthUserFromUserCredentials(support.user),
            })
            .plans.aiImport.resumeAiImport({ jobId })
        ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

        expect(await readJob(jobId)).toEqual(before);
        expect(await readAxes()).toEqual([]);
        expect(queue.add).not.toHaveBeenCalled();
        expect(llm.complete).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
      }
    );

    test('revérifie les droits entre préparation et transaction', async () => {
      const jobId = await enqueue();
      const preparation = app.get(PrepareElectrificationImportService);
      const prepare = preparation.prepare.bind(preparation);
      vi.spyOn(preparation, 'prepare').mockImplementationOnce(
        async (...args) => {
          const result = await prepare(...args);
          assert(result.success, JSON.stringify(result));
          await db.db
            .update(utilisateurCollectiviteAccessTable)
            .set({ role: CollectiviteRole.LECTURE })
            .where(
              and(
                eq(
                  utilisateurCollectiviteAccessTable.collectiviteId,
                  collectiviteId()
                ),
                eq(utilisateurCollectiviteAccessTable.userId, user().id)
              )
            );
          return result;
        }
      );

      await worker.generate(jobId);

      expect(await readAxes()).toEqual([]);
      expect(await readFiches()).toEqual([]);
      expect(await readValeurs()).toEqual([]);
      expect(await readJob(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
      });
      expect(
        app.get(NotifyPlanImportService).notifyPlanImported
      ).not.toHaveBeenCalled();
    });

    test('un ancien attempt ne valide ni ne met en échec le nouveau job', async () => {
      const jobId = await enqueue();
      const markDone = repository.markDone.bind(repository);
      vi.spyOn(repository, 'markDone').mockImplementationOnce(async (input) => {
        await db.db
          .update(aiPlanImportJobTable)
          .set({ attempt: input.attempt + 1, status: 'pending' })
          .where(eq(aiPlanImportJobTable.id, jobId));
        return markDone(input);
      });

      await worker.generate(jobId);
      await worker.recordTerminalFailure(jobId, 'Échec du worker précédent', 0);

      expect(await readAxes()).toEqual([]);
      expect(await readFiches()).toEqual([]);
      expect(await readValeurs()).toEqual([]);
      expect(await readJob(jobId)).toMatchObject({
        status: 'pending',
        attempt: 1,
        createdPlanId: null,
        error: null,
      });
      const current = await readJob(jobId);
      expect(
        (
          await storage.downloadDocument({
            bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
            key: current.sourcePath,
          })
        ).success
      ).toBe(true);
      expect(
        app.get(NotifyPlanImportService).notifyPlanImported
      ).not.toHaveBeenCalled();
    });

    test('une exception de notification laisse le plan réussi et ne relance pas sa création', async () => {
      const jobId = await enqueue();
      vi.mocked(
        app.get(NotifyPlanImportService).notifyPlanImported
      ).mockRejectedValueOnce(new Error('Notification indisponible'));

      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
      });
      const before = await readAxes();
      await worker.generate(jobId);
      expect(await readAxes()).toEqual(before);
      expect(await readFiches()).toHaveLength(1);
    });

    test('conserve la publication admise après activation d’un autre catalogue', async () => {
      const actionCode = 'action-publiee';
      const sousActionCode = 'complement-catalogue';
      const initialTitle = 'Complément de la publication admise';
      const nextTitle = 'Complément de la publication suivante';
      catalogue.fiches.actions = [
        {
          code: actionCode,
          validation: 'validated',
          axeNumero: 1,
          sousAxeNumero: null,
          champs: { titre: 'Action du catalogue' },
          aides: [],
          indicateurCodes: [],
          sousActions: [
            { code: sousActionCode, champs: { titre: initialTitle } },
          ],
        },
      ];
      const admitted = structuredClone(catalogue);
      data.catalogues.set(admitted.version, admitted);
      const document = {
        fields: {
          "Code de l'action de référence ou URL de l'action (facultatif)":
            actionCode,
        },
      };
      const jobId = await enqueue(document);
      catalogue.version = `${admitted.version}-next`;
      catalogue.fiches.actions[0].sousActions[0].champs.titre = nextTitle;

      await worker.generate(jobId);

      expect(await status(jobId)).toMatchObject({
        status: 'done',
        createdPlanId: expect.any(Number),
      });
      expect((await readJob(jobId)).options.catalogueVersion).toBe(
        admitted.version
      );
      expect(await readFiches()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            referenceCode: sousActionCode,
            referenceParentCode: actionCode,
            titre: initialTitle,
          }),
        ])
      );
      expect(await readFiches()).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ titre: nextTitle })])
      );
      const nextJobId = await enqueue({
        fields: {
          ...document.fields,
          "Intitulé de l'action": 'Action du second import',
        },
      });
      expect((await readJob(nextJobId)).options.catalogueVersion).toBe(
        catalogue.version
      );
      await worker.generate(nextJobId);
      expect(await status(nextJobId)).toMatchObject({ status: 'done' });
      expect(
        (await readFiches())
          .filter(({ referenceCode }) => referenceCode === sousActionCode)
          .map(({ titre }) => titre)
          .sort()
      ).toEqual([initialTitle, nextTitle].sort());
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('conserve le document après une panne du catalogue entre autorisation et extraction', async () => {
      const jobId = await enqueue();
      const queued = await readJob(jobId);
      const getCatalogue = data.getCatalogue.bind(data);
      const read = vi
        .spyOn(data, 'getCatalogue')
        .mockImplementationOnce(getCatalogue)
        .mockResolvedValueOnce(failure('STORAGE_ERROR'));
      await worker.generate(jobId);
      read.mockRestore();
      expect(await readJob(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
        checkpoint: null,
      });
      expect(await status(jobId)).toMatchObject({
        report: {
          issues: [
            expect.objectContaining({
              code: 'ELECTRIFICATION_CATALOGUE_UNREADABLE',
            }),
          ],
        },
      });
      expect(
        (
          await storage.downloadDocument({
            bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
            key: queued.sourcePath,
          })
        ).success
      ).toBe(true);
      expect(await readAxes()).toEqual([]);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });

    test('garde source et checkpoint si la publication admise est indisponible', async () => {
      const jobId = await enqueue({
        fields: {
          "Code de l'action de référence ou URL de l'action (facultatif)":
            'action-inconnue',
        },
      });
      const queued = await readJob(jobId);
      const source = await storage.downloadDocument({
        bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
        key: queued.sourcePath,
      });
      assert(source.success);
      await worker.generate(jobId);
      const failed = await readJob(jobId);
      assert(failed.checkpoint);
      await storage.storeDocument({
        bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
        key: queued.sourcePath,
        content: source.data.buffer,
        contentType: source.data.mimeType,
      });
      // Reprise déjà en file ; la publication initiale devient indisponible.
      await db.db
        .update(aiPlanImportJobTable)
        .set({ status: 'pending', attempt: 1 })
        .where(eq(aiPlanImportJobTable.id, jobId));
      const admittedCatalogueVersion = catalogue.version;
      catalogue.version = `${admittedCatalogueVersion}-updated`;
      try {
        await worker.generate(jobId);
      } finally {
        catalogue.version = admittedCatalogueVersion;
      }

      expect(await readJob(jobId)).toMatchObject({
        status: 'failed',
        createdPlanId: null,
        checkpoint: failed.checkpoint,
      });
      expect(await readAxes()).toEqual([]);
      expect(
        (
          await storage.downloadDocument({
            bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
            key: queued.sourcePath,
          })
        ).success
      ).toBe(true);
      expect(llm.complete).not.toHaveBeenCalled();
      expect(llm.chat).not.toHaveBeenCalled();
    });
  }
);
