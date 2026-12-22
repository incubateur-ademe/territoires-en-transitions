import { ElectrificationDataService } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.service';
import {
  buildInMemoryElectrificationData,
  electrificationCatalogueFixture,
} from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.test-fixture';
import { CheckElectrificationCreationService } from '@tet/backend/plans/plans/electrification/check-electrification-creation.service';
import { CheckElectrificationEligibilityService } from '@tet/backend/plans/plans/electrification/check-electrification-eligibility/check-electrification-eligibility.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { StoreDocumentService } from '@tet/backend/collectivites/documents/store-document/store-document.service';
import { ListPlanTypesService } from '@tet/backend/plans/plans/list-plan-types/list-plan-types.service';
import { UpsertPlanService } from '@tet/backend/plans/plans/upsert-plan/upsert-plan.service';
import { PlanVerificationRepository } from '@tet/backend/plans/plans/verify-plan/plan-verification.repository';
import { failure, success } from '@tet/backend/utils/result.type';
import { DocumentStorageErrorEnum } from '@tet/backend/utils/supabase/document-storage.errors';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import { PCAET_PLAN_TYPE_KEY } from '@tet/domain/demarches';
import {
  AiPlanImportProfileEnum,
  ELECTRIFICATION_PLAN_TYPE_KEY,
} from '@tet/domain/plans';
import { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import {
  AiPlanImportJobRepository,
  CreateJobInput,
} from '../ai-plan-import-job.repository';
import { AiPlanImportErrorEnum } from '../ai-plan-import.errors';
import { AiPlanImportJobData } from '../ai-plan-import.queue';
import { ElectrificationImportProfileAdapter } from '../electrification/validate-import/electrification-import-profile.adapter';
import { ValidateImportProfileService } from '../validate-import-profile/validate-import-profile.service';
import {
  AiPlanImportJob,
  AiPlanImportJobOptions,
  AiPlanImportJobStatusEnum,
} from '../models/ai-plan-import-job';
import { initialStepStates } from '../pipeline/run-import-pipeline';
import { EnqueueImportService } from './enqueue-import.service';
import { GenericImportProfileAdapter } from '../generic/generic-import-profile.adapter';
import { PcaetImportProfileAdapter } from '../pcaet/pcaet-import-profile.adapter';
import { ExpireImportQuestionsService } from '../expire-import-questions/expire-import-questions.service';

const jobId = '9d760311-40ad-4d81-b1f7-1bd5666b09d2';

const user = { id: 'user-1' } as AuthenticatedUser;

const options = {
  instructions: '',
  planName: 'Plan importé',
  planType: 4,
  withVerifications: true,
  withSousActions: true,
  disabledFields: [],
} satisfies AiPlanImportJobOptions;

const job: AiPlanImportJob = {
  id: jobId,
  collectiviteId: 10,
  createdBy: 'user-1',
  status: AiPlanImportJobStatusEnum.PENDING,
  options,
  stepStates: initialStepStates(),
  sourcePath: '10/abc',
  draft: null,
  error: null,
  createdPlanId: 42,
  fichierId: 7,
  startedAt: null,
  finishedAt: null,
  stats: null,
  question: null,
  attempt: 0,
  createdAt: '2026-06-11T00:00:00Z',
  modifiedAt: '2026-06-11T00:00:00Z',
};

const toCsvFile = () => {
  const buffer = Buffer.from('axe,titre\n1,Action', 'utf-8');
  return {
    buffer,
    filename: 'plan.csv',
    mimeType: 'text/csv',
    size: buffer.length,
  };
};

const toPdfFile = () => {
  const buffer = Buffer.from('%PDF-1.7\ncontenu', 'utf-8');
  return {
    buffer,
    filename: 'plan.pdf',
    mimeType: 'application/pdf',
    size: buffer.length,
  };
};

const toBinaryDeclaredAsCsv = () => {
  const buffer = Buffer.from([0x00, 0x01, 0x02, 0x03]);
  return {
    buffer,
    filename: 'plan.csv',
    mimeType: 'text/csv',
    size: buffer.length,
  };
};

const toTruncatedZip = () => {
  const buffer = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  return {
    buffer,
    filename: 'plan.xlsx',
    mimeType: 'application/octet-stream',
    size: buffer.length,
  };
};

const toXlsxBomb = () => {
  const entries = [
    { name: '[Content_Types].xml', uncompressedBytes: 100 },
    { name: 'xl/sharedStrings.xml', uncompressedBytes: 4_000_000_000 },
  ];
  const localStub = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  const directory = Buffer.concat(
    entries.map(({ name, uncompressedBytes }) => {
      const nameBuffer = Buffer.from(name, 'utf-8');
      const header = Buffer.alloc(46);
      header.writeUInt32LE(0x02014b50, 0);
      header.writeUInt32LE(uncompressedBytes, 24);
      header.writeUInt16LE(nameBuffer.length, 28);
      return Buffer.concat([header, nameBuffer]);
    })
  );
  const endOfDirectory = Buffer.alloc(22);
  endOfDirectory.writeUInt32LE(0x06054b50, 0);
  endOfDirectory.writeUInt16LE(entries.length, 10);
  endOfDirectory.writeUInt32LE(directory.length, 12);
  endOfDirectory.writeUInt32LE(localStub.length, 16);
  const buffer = Buffer.concat([localStub, directory, endOfDirectory]);
  return {
    buffer,
    filename: 'plan.xlsx',
    mimeType: 'application/octet-stream',
    size: buffer.length,
  };
};

type MockOverrides = {
  isAllowed?: boolean;
  isFeatureEnabled?: boolean;
  superAdminRole?: boolean;
  superAdminRoleError?: Error;
  canImportInParallel?: boolean;
  canImportWithoutDailyQuota?: boolean;
  countInFlight?: number;
  planTypes?: { id: number; categorie?: string; type?: string }[];
  createWithinQuotas?: () => Promise<unknown>;
  previousImport?: unknown;
  storeDocument?: () => Promise<unknown>;
  queueAdd?: () => Promise<unknown>;
};

const buildService = (overrides: MockOverrides = {}) => {
  const isAllowed = vi.fn(async (_user: unknown, operation: string) =>
    (
      operation === 'plans.fiches.import_in_parallel'
        ? overrides.canImportInParallel ?? false
        : operation === 'plans.fiches.import_without_daily_quota'
        ? overrides.canImportWithoutDailyQuota ?? false
        : overrides.isAllowed ?? true
    )
      ? { success: true as const, data: undefined }
      : { success: false as const, error: 'UNAUTHORIZED' as const }
  );
  const permissions = {
    isAllowed,
    hasSuperAdminRole: vi.fn(async () => {
      if (overrides.superAdminRoleError) throw overrides.superAdminRoleError;
      return overrides.superAdminRole ?? false;
    }),
  } as unknown as PermissionService;

  const createWithinQuotas = vi.fn<
    (
      input: CreateJobInput,
      quotas: { limitUserInFlight: boolean; limitDailyImports: boolean }
    ) => Promise<unknown>
  >(overrides.createWithinQuotas ?? (async () => success(job)));
  const deleteIfPending = vi.fn(async () => success(undefined));
  const findPreviousImport = vi.fn(async () =>
    success(overrides.previousImport ?? null)
  );
  const jobRepository = {
    countInFlight: vi.fn(async () => success(overrides.countInFlight ?? 0)),
    createWithinQuotas,
    deleteIfPending,
    findPreviousImport,
    purgeFailedCheckpoints: vi.fn(async () => success(undefined)),
  } as unknown as AiPlanImportJobRepository;

  const uploadBuffer = vi.fn(
    async (_id: number, _file: unknown, confidentiel: boolean) =>
      success({ id: 7, confidentiel })
  );
  const storeDocumentService = {
    uploadBuffer,
  } as unknown as StoreDocumentService;
  const deleteImportingPlan = vi.fn(async () => success(undefined));
  const planVerificationRepository = {
    deleteImportingPlan,
  } as unknown as PlanVerificationRepository;

  const storeDocument = vi.fn<
    (
      input: Parameters<DocumentStorageService['storeDocument']>[0]
    ) => Promise<unknown>
  >(overrides.storeDocument ?? (async () => success({ key: 'stored' })));
  const removeDocument = vi.fn(async () => success(undefined));
  const documentStorage = {
    storeDocument,
    removeDocument,
  } as unknown as DocumentStorageService;

  const add = vi.fn(overrides.queueAdd ?? (async () => undefined));
  const queue = { add } as unknown as Queue<AiPlanImportJobData>;

  const listPlanTypes = vi.fn(
    async () => overrides.planTypes ?? [{ id: 4, ...PCAET_PLAN_TYPE_KEY }]
  );
  const listPlanTypesService = {
    listPlanTypes,
  } as unknown as ListPlanTypesService;

  const capture = vi.fn();
  const trackingService = {
    capture,
    isFeatureEnabled: vi
      .fn()
      .mockResolvedValue(overrides.isFeatureEnabled ?? true),
  } as unknown as TrackingService;
  const data = buildInMemoryElectrificationData({
    catalogue: () => electrificationCatalogueFixture,
  }) as unknown as ElectrificationDataService;
  const electrification = new ElectrificationImportProfileAdapter(
    new CheckElectrificationCreationService(trackingService, permissions),
    new CheckElectrificationEligibilityService(data, permissions),
    listPlanTypesService,
    data
  );
  const pcaet = new PcaetImportProfileAdapter();
  const capabilities = new ValidateImportProfileService(
    permissions,
    listPlanTypesService,
    {
      [AiPlanImportProfileEnum.PCAET]: pcaet,
      [AiPlanImportProfileEnum.ELECTRIFICATION]: electrification,
      [AiPlanImportProfileEnum.GENERIC]: new GenericImportProfileAdapter(),
    }
  );

  const service = new EnqueueImportService(
    permissions,
    jobRepository,
    documentStorage,
    trackingService,
    storeDocumentService,
    {} as UpsertPlanService,
    planVerificationRepository,
    capabilities,
    {
      expire: vi.fn(async () => undefined),
    } as unknown as ExpireImportQuestionsService,
    queue
  );

  return {
    service,
    capabilities,
    electrification,
    capture,
    createWithinQuotas,
    deleteIfPending,
    deleteImportingPlan,
    findPreviousImport,
    uploadBuffer,
    storeDocument,
    removeDocument,
    listPlanTypes,
    add,
  };
};

describe('EnqueueImportService', () => {
  it('isole une erreur de disponibilité au profil concerné', async () => {
    const { capabilities, electrification } = buildService();
    vi.spyOn(electrification, 'checkAvailability').mockRejectedValue(
      new Error('catalogue indisponible')
    );

    const result = await capabilities.getCapabilities(
      { collectiviteId: 10 },
      { user }
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.profiles).toContainEqual({
      profile: AiPlanImportProfileEnum.PCAET,
      available: true,
    });
    expect(result.data.profiles).toContainEqual({
      profile: AiPlanImportProfileEnum.ELECTRIFICATION,
      available: false,
    });
  });

  it('refuse le type Électrification avant tout stockage ou mise en file', async () => {
    const { service, uploadBuffer, storeDocument, createWithinQuotas, add } =
      buildService({
        planTypes: [{ id: 73, ...ELECTRIFICATION_PLAN_TYPE_KEY }],
      });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options: { ...options, planType: 73 },
    });

    expect(result).toEqual(
      failure(AiPlanImportErrorEnum.ELECTRIFICATION_REQUIRES_DEDICATED_IMPORT)
    );
    expect(uploadBuffer).not.toHaveBeenCalled();
    expect(storeDocument).not.toHaveBeenCalled();
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it.each([
    [
      'annexe-3-electrification',
      AiPlanImportErrorEnum.IMPORT_PROFILE_UNAVAILABLE,
    ],
    ['unknown', AiPlanImportErrorEnum.UNKNOWN_IMPORT_PROFILE],
  ])(
    'refuse %s avant tout effet de bord même en mode support',
    async (profile, error) => {
      const { service, uploadBuffer, storeDocument, createWithinQuotas, add } =
        buildService({ canImportInParallel: true });

      const result = await service.enqueue({
        collectiviteId: 10,
        user,
        file: toCsvFile(),
        options: { ...options, profile } as AiPlanImportJobOptions,
      });

      expect(result).toEqual({ success: false, error });
      expect(uploadBuffer).not.toHaveBeenCalled();
      expect(storeDocument).not.toHaveBeenCalled();
      expect(createWithinQuotas).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
    }
  );

  it.each([undefined, 'generic'] as const)(
    'enregistre le contrat du PCAET pour le profil %s sans reprendre les métadonnées client',
    async (profile) => {
      const { service, createWithinQuotas } = buildService();
      const result = await service.enqueue({
        collectiviteId: 10,
        user,
        file: toCsvFile(),
        options: {
          ...options,
          profile,
          contractVersion: 999,
          catalogueVersion: 'catalogue-client',
          schemaVersion: 999,
          templateVersion: 'canevas-client',
          withSecteurs: false,
          origine: 'etape_documents',
          demarcheId: 42,
        } as unknown as AiPlanImportJobOptions,
      });

      expect(result).toMatchObject({ success: true, data: { planId: 42 } });
      expect(createWithinQuotas.mock.calls[0][0].options).toMatchObject({
        profile: 'generic',
        contractVersion: 1,
        catalogueVersion: null,
        withSecteurs: true,
        origine: 'etape_documents',
        demarcheId: 42,
      });
      expect(
        createWithinQuotas.mock.calls[0][0].options.schemaVersion
      ).toBeUndefined();
      expect(createWithinQuotas.mock.calls[0][0].options).not.toHaveProperty(
        'templateVersion'
      );
    }
  );

  it('retourne le jobId et enfile avec le même id en clé de dédup BullMQ', async () => {
    const { service, add } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: true,
      data: { profile: 'generic', jobId, planId: 42 },
    });
    expect(add).toHaveBeenCalledWith(
      'generate-import-draft',
      { jobId },
      { jobId }
    );
  });

  it("émet l'événement de lancement une fois le job enfilé", async () => {
    const { service, capture } = buildService();

    await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(capture).toHaveBeenCalledWith({
      distinctId: user.id,
      event: 'plans:import-ia:started',
      properties: expect.objectContaining({
        collectiviteId: 10,
        jobId,
        mimeType: 'text/csv',
        fileSizeBytes: expect.any(Number),
      }),
      groups: { collectivite: '10' },
    });
  });

  it.each([
    { canImportInParallel: false, canImportWithoutDailyQuota: false },
    { canImportInParallel: true, canImportWithoutDailyQuota: false },
    { canImportInParallel: false, canImportWithoutDailyQuota: true },
    { canImportInParallel: true, canImportWithoutDailyQuota: true },
  ])(
    'applique séparément les permissions de quota : parallèle=$canImportInParallel, sans quota journalier=$canImportWithoutDailyQuota',
    async ({ canImportInParallel, canImportWithoutDailyQuota }) => {
      const { service, createWithinQuotas } = buildService({
        canImportInParallel,
        canImportWithoutDailyQuota,
      });

      await service.enqueue({
        collectiviteId: 10,
        user,
        file: toCsvFile(),
        options,
      });

      expect(createWithinQuotas.mock.calls[0][1]).toEqual({
        limitUserInFlight: !canImportInParallel,
        limitDailyImports: !canImportWithoutDailyQuota,
        createPlan: expect.any(Function),
      });
    }
  );

  it('refuse un type de plan inconnu avant tout stockage ou enfilement', async () => {
    const { service, createWithinQuotas, storeDocument, add } = buildService({
      planTypes: [{ id: 1 }],
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options: { ...options, planType: 999 },
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.UNKNOWN_PLAN_TYPE,
    });
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(storeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it.each([
    {
      profile: undefined,
      planType: { id: 4, ...PCAET_PLAN_TYPE_KEY },
      withSecteurs: true,
    },
    {
      profile: AiPlanImportProfileEnum.PCAET,
      planType: { id: 4, ...PCAET_PLAN_TYPE_KEY },
      withSecteurs: true,
    },
    {
      profile: AiPlanImportProfileEnum.GENERIC,
      planType: { id: 4, categorie: 'Plans thématiques', type: 'Mobilité' },
      withSecteurs: false,
    },
  ])(
    'accepte un type de plan existant et résout les secteurs ($profile, $withSecteurs)',
    async ({ profile, planType, withSecteurs }) => {
      const { service, add, createWithinQuotas } = buildService({
        planTypes: [planType],
      });

      const result = await service.enqueue({
        collectiviteId: 10,
        user,
        file: toCsvFile(),
        options: {
          ...options,
          profile,
          planType: 4,
          withSecteurs: !withSecteurs,
        },
      });

      expect(result).toMatchObject({ success: true });
      expect(add).toHaveBeenCalled();
      expect(createWithinQuotas.mock.calls[0][0].options).toMatchObject({
        profile: profile ?? AiPlanImportProfileEnum.GENERIC,
        withSecteurs,
      });
    }
  );

  it('accepte un plan sans type par le profil générique, sans secteurs', async () => {
    const { service, createWithinQuotas } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options: { ...options, planType: undefined },
    });

    expect(result).toMatchObject({ success: true });
    expect(createWithinQuotas.mock.calls[0][0].options).toMatchObject({
      profile: AiPlanImportProfileEnum.GENERIC,
      withSecteurs: false,
    });
  });

  it.each([
    { name: 'type absent', planType: undefined },
    {
      name: 'catégorie différente',
      planType: {
        id: 4,
        categorie: 'Autre catégorie',
        type: PCAET_PLAN_TYPE_KEY.type,
      },
    },
    {
      name: 'type différent',
      planType: {
        id: 4,
        categorie: PCAET_PLAN_TYPE_KEY.categorie,
        type: 'Autre type',
      },
    },
  ])(
    'refuse le profil PCAET avant tout effet de bord : $name',
    async ({ planType }) => {
      const { service, createWithinQuotas, uploadBuffer, storeDocument, add } =
        buildService({
          planTypes: planType ? [planType] : [],
        });
      const result = await service.enqueue({
        collectiviteId: 10,
        user,
        file: toCsvFile(),
        options: {
          ...options,
          profile: AiPlanImportProfileEnum.PCAET,
          planType: planType?.id,
        },
      });
      expect(result).toEqual({
        success: false,
        error: AiPlanImportErrorEnum.IMPORT_PROFILE_PLAN_TYPE_MISMATCH,
      });
      expect(createWithinQuotas).not.toHaveBeenCalled();
      expect(uploadBuffer).not.toHaveBeenCalled();
      expect(storeDocument).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
    }
  );

  it('écrit le même sourcePath dans la ligne du job et dans le storage', async () => {
    const { service, createWithinQuotas, storeDocument } = buildService();

    await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    const createdWith = createWithinQuotas.mock.calls[0][0];
    expect(createdWith.sourcePath).toMatch(/^10\//);
    expect(storeDocument).toHaveBeenCalledWith(
      expect.objectContaining({ key: createdWith.sourcePath })
    );
  });

  it('stocke avec le mime détecté dans le contenu, pas le mime déclaré', async () => {
    const { service, storeDocument } = buildService();

    await service.enqueue({
      collectiviteId: 10,
      user,
      file: { ...toPdfFile(), filename: 'plan.csv', mimeType: 'text/csv' },
      options,
    });

    expect(storeDocument).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: 'application/pdf' })
    );
  });

  it('refuse sans permission et sans aucun effet de bord', async () => {
    const { service, createWithinQuotas, storeDocument, add } = buildService({
      isAllowed: false,
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.UNAUTHORIZED,
    });
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(storeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it("refuse une clé d'API restreinte sans aucun effet de bord, même autorisée", async () => {
    const { service, createWithinQuotas, storeDocument, add } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user: {
        ...user,
        jwtPayload: {
          ...user.jwtPayload,
          permissions: ['plans.fiches.import', 'plans.fiches.create'],
        },
      },
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.UNAUTHORIZED,
    });
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(storeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('refuse un binaire déclaré csv sans aucun effet de bord', async () => {
    const { service, createWithinQuotas, storeDocument, add } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toBinaryDeclaredAsCsv(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.UNSUPPORTED_FILE_TYPE,
    });
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(storeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('mappe un zip sans structure xlsx sur UNSUPPORTED_FILE_TYPE', async () => {
    const { service } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toTruncatedZip(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.UNSUPPORTED_FILE_TYPE,
    });
  });

  it('mappe un xlsx déclarant plus de 100 Mo décompressés sur FILE_TOO_LARGE', async () => {
    const { service, capture } = buildService();

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toXlsxBomb(),
      options: { ...options, origine: 'etape_documents', demarcheId: 42 },
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.FILE_TOO_LARGE,
    });
    // Le refus est capté, avec son code et son origine, jamais le nom du fichier.
    expect(capture).toHaveBeenCalledWith({
      distinctId: user.id,
      event: 'plans:import-ia:refused',
      properties: expect.objectContaining({
        collectiviteId: 10,
        reason: AiPlanImportErrorEnum.FILE_TOO_LARGE,
        origine: 'etape_documents',
        demarcheId: 42,
      }),
      groups: { collectivite: '10' },
    });
  });

  it('refuse au-delà de 20 jobs in-flight sans créer de ligne', async () => {
    const { service, createWithinQuotas } = buildService({
      countInFlight: 20,
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.TOO_MANY_IN_FLIGHT_JOBS,
    });
    expect(createWithinQuotas).not.toHaveBeenCalled();
  });

  it.each([
    AiPlanImportErrorEnum.IN_FLIGHT_JOB_EXISTS,
    AiPlanImportErrorEnum.USER_IN_FLIGHT_JOB_EXISTS,
    AiPlanImportErrorEnum.DAILY_QUOTA_EXCEEDED,
  ])('propage le refus %s sans toucher storage ni queue', async (error) => {
    const { service, storeDocument, add } = buildService({
      createWithinQuotas: async () => failure(error),
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({ success: false, error });
    expect(storeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it("supprime la ligne pending quand l'upload storage échoue", async () => {
    const {
      service,
      deleteIfPending,
      deleteImportingPlan,
      removeDocument,
      add,
    } = buildService({
      storeDocument: async () =>
        failure(DocumentStorageErrorEnum.WRITE_DOCUMENT_ERROR),
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.STORAGE_ERROR,
    });
    expect(deleteIfPending).toHaveBeenCalledWith(jobId);
    expect(deleteImportingPlan).toHaveBeenCalledWith(42);
    expect(removeDocument).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it("supprime l'objet storage puis la ligne quand la mise en file d'attente échoue", async () => {
    const { service, deleteIfPending, removeDocument, storeDocument, capture } =
      buildService({
        queueAdd: async () => {
          throw new Error('redis down');
        },
      });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.CREATE_JOB_ERROR,
    });
    const storedKey = storeDocument.mock.calls[0][0].key;
    expect(removeDocument).toHaveBeenCalledWith({
      bucketId: 'ai-plan-import-sources',
      key: storedKey,
    });
    expect(deleteIfPending).toHaveBeenCalledWith(jobId);
    expect(removeDocument.mock.invocationCallOrder[0]).toBeLessThan(
      deleteIfPending.mock.invocationCallOrder[0]
    );
    // Pas de lancement annoncé : seul le refus est capté.
    expect(capture.mock.calls.map(([params]) => params.event)).toEqual([
      'plans:import-ia:refused',
    ]);
  });

  it('range le fichier dans la bibliothèque et rattache sa ligne au job', async () => {
    const { service, uploadBuffer, createWithinQuotas } = buildService();

    await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(uploadBuffer).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ originalname: 'plan.csv' }),
      false,
      user
    );
    expect(createWithinQuotas.mock.calls[0][0].fichierId).toBe(7);
  });

  describe("Confidentialité de l'annexe 3", () => {
    const setup = () => {
      const { service, uploadBuffer, createWithinQuotas } = buildService({
        superAdminRole: true,
        planTypes: [{ id: 73, ...ELECTRIFICATION_PLAN_TYPE_KEY }],
        createWithinQuotas: async () =>
          success({ ...job, createdPlanId: null }),
      });
      const enqueue = (confirmReimport = false) =>
        service.enqueue({
          collectiviteId: 10,
          user,
          file: toPdfFile(),
          confirmReimport,
          options: {
            ...options,
            planType: 73,
            profile: AiPlanImportProfileEnum.ELECTRIFICATION,
          },
        });
      return { enqueue, uploadBuffer, createWithinQuotas };
    };

    it('dépose le document en mode confidentiel dès sa création', async () => {
      const { enqueue, uploadBuffer } = setup();
      expect((await enqueue()).success).toBe(true);
      expect(uploadBuffer).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ mimetype: 'application/pdf' }),
        true,
        user
      );
    });

    it('refuse un fichier déjà partagé même après confirmation du réimport', async () => {
      const { enqueue, uploadBuffer, createWithinQuotas } = setup();
      uploadBuffer.mockResolvedValueOnce(
        success({ id: 7, confidentiel: false })
      );
      expect(await enqueue(true)).toEqual(failure('SOURCE_NOT_CONFIDENTIAL'));
      expect(createWithinQuotas).not.toHaveBeenCalled();
    });
  });

  it('refuse un fichier déjà importé dans un plan existant, sans effet de bord', async () => {
    const { service, uploadBuffer, createWithinQuotas, add } = buildService({
      previousImport: {
        planId: 3,
        planNom: 'Plan importé',
        planStatus: 'to_verify',
        importedAt: '2026-10-01T00:00:00Z',
      },
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
    });

    expect(result).toEqual({
      success: false,
      error: AiPlanImportErrorEnum.ALREADY_IMPORTED,
    });
    expect(uploadBuffer).not.toHaveBeenCalled();
    expect(createWithinQuotas).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('relance un fichier déjà importé quand le ré-import est confirmé', async () => {
    const { service, findPreviousImport, add } = buildService({
      previousImport: {
        planId: 3,
        planNom: 'Plan importé',
        planStatus: 'to_verify',
        importedAt: '2026-10-01T00:00:00Z',
      },
    });

    const result = await service.enqueue({
      collectiviteId: 10,
      user,
      file: toCsvFile(),
      options,
      confirmReimport: true,
    });

    expect(result).toMatchObject({ success: true });
    expect(findPreviousImport).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalled();
  });
});
