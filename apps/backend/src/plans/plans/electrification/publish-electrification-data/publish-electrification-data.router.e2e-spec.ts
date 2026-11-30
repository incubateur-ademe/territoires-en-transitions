import gristAxes from './sources/__fixtures__/electrification-grist-axes.json';
import ImportIndicateurDefinitionService from '@tet/backend/indicateurs/import-indicateurs/import-indicateur-definition.service';
import { sampleImportIndicateurDefinition } from '@tet/backend/indicateurs/import-indicateurs/samples/import-indicateur-definition.sample';
import { indicateurReferenceExterneTable } from '@tet/backend/indicateurs/indicateur/indicateur-reference-externe.table';
import { INestApplication, Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SyncElectrificationDataModule } from '../sync-electrification-data/sync-electrification-data.module';
import { SyncElectrificationDataService } from '../sync-electrification-data/sync-electrification-data.service';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { electrificationDataSelectionTable as selectionTable } from './electrification-data-selection.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { GenerateImportDraftWorker } from '@tet/backend/plans/ai-plan-import/generate-import-draft/generate-import-draft.worker';
import {
  getAuthUserFromUserCredentials,
  getDisposableTestApp,
  getTestRouter,
} from '@tet/backend/test';
import { addUserRoleSupport } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import SupabaseService from '@tet/backend/utils/database/supabase.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { FakeLlmRepository } from '@tet/backend/utils/llm/repositories/fake/fake-llm.repository';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  ElectrificationConfig,
  ElectrificationLaureatsConfig,
} from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq, or } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  onTestFinished,
} from 'vitest';
import { electrificationStorageConfig } from '../config/electrification-storage.config';
import { ElectrificationDataService } from './electrification-data.service';
import { PrepareElectrificationDataService } from './prepare-electrification-data.service';
import {
  electrificationCatalogueFixture,
  buildElectrificationReferencesFixture,
} from './electrification-data.test-fixture';
import { ElectrificationDataKind } from './publish-electrification-data.input';
import { CheckElectrificationEligibilityService } from '../check-electrification-eligibility/check-electrification-eligibility.service';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { ReadElectrificationGristService } from './sources/read-electrification-grist.service';
import { ReadElectrificationLaureatsService } from './sources/read-electrification-laureats.service';
import { electrificationGristConfig } from '../config/electrification-grist.config';

describe('Publication des données Électrification', () => {
  let app: INestApplication;
  let syncApp: TestingModule;
  let sync: SyncElectrificationDataService;
  let db: DatabaseService;
  let storage: SupabaseService;
  let data: ElectrificationDataService;
  let admin: ReturnType<TrpcRouter['createCaller']>;
  let adminUser: ReturnType<typeof getAuthUserFromUserCredentials>;
  let memberUser: ReturnType<typeof getAuthUserFromUserCredentials>;
  let member: ReturnType<TrpcRouter['createCaller']>;
  let collectiviteId: number;
  let siren: string;
  const laureatsDocumentId = 'test-laureats-document';
  let cleanupRole: (() => Promise<void>) | undefined;
  let selectionsSaved = false;
  const versions: { kind: ElectrificationDataKind; version: string }[] = [];
  const previous = new Map<
    ElectrificationDataKind,
    typeof selectionTable.$inferSelect
  >();
  const reference = `test-publication-${randomUUID()}`;

  const catalogue = (): ElectrificationConfig => {
    const result = structuredClone(electrificationCatalogueFixture);
    result.version = randomUUID();
    result.fiches = { actions: [], indicateurs: [] };
    for (const engagement of result.engagements) {
      for (const cible of engagement.cibles) cible.validation = 'pending';
    }
    return result;
  };
  const laureats = (): ElectrificationLaureatsConfig => ({
    version: randomUUID(),
    source: `https://grist.numerique.gouv.fr/${laureatsDocumentId}`,
    validFrom: '2020-01-01T00:00:00.000Z',
    validUntil: null,
    laureats: [{ reference: 'laureat-test', collectiviteId }],
  });
  const failActivationOnce = (database: DatabaseService) => {
    const transaction = database.db.transaction.bind(database.db);
    return vi
      .spyOn(database.db, 'transaction')
      .mockImplementationOnce((action, config) =>
        transaction(async (tx) => {
          await action(tx);
          throw new Error('Injected failure after selection write');
        }, config)
      );
  };

  const publish = (
    kind: ElectrificationDataKind,
    payload: ElectrificationConfig | ElectrificationLaureatsConfig
  ) => {
    versions.push({ kind, version: payload.version });
    return admin.plans.plans.electrificationData.publish({
      kind,
      data: payload,
    });
  };

  beforeAll(async () => {
    app = await getDisposableTestApp({
      overrides: (builder) => {
        builder
          .overrideProvider(LlmService)
          .useValue(new LlmService(new FakeLlmRepository()));
        builder.overrideProvider(GenerateImportDraftWorker).useValue({});
      },
    });
    syncApp = await Test.createTestingModule({
      imports: [SyncElectrificationDataModule],
    }).compile();
    sync = syncApp.get(SyncElectrificationDataService);
    db = app.get(DatabaseService);
    storage = app.get(SupabaseService);
    data = app.get(ElectrificationDataService);
    const router = await getTestRouter(app);
    const fixture = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectiviteId = fixture.collectivite.id;
    siren = String(800000000 + collectiviteId);
    await db.db
      .update(collectiviteTable)
      .set({ siren })
      .where(eq(collectiviteTable.id, collectiviteId));
    memberUser = getAuthUserFromUserCredentials(fixture.user);
    member = router.createCaller({ user: memberUser });
    const adminFixture = await addTestCollectiviteAndUser(db);
    adminUser = getAuthUserFromUserCredentials(adminFixture.user);
    ({ cleanup: cleanupRole } = await addUserRoleSupport({
      databaseService: db,
      userId: adminUser.id,
      isSuperAdminRoleEnabled: true,
    }));
    admin = router.createCaller({ user: adminUser });
    // Conserve la sélection locale : la recette ne remplace pas les données du développeur.
    for (const selection of await db.db.select().from(selectionTable)) {
      previous.set(selection.kind, selection);
    }
    selectionsSaved = true;
  });

  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await syncApp?.close();
    await cleanupRole?.();
    if (!storage || !selectionsSaved) {
      await app?.close();
      return;
    }
    await db.db.delete(selectionTable);
    if (previous.size)
      await db.db.insert(selectionTable).values([...previous.values()]);
    await storage.client.storage
      .from(electrificationStorageConfig.bucket)
      .remove(
        versions.map(
          ({ kind, version }) =>
            `${kind}/versions/${createHash('sha256')
              .update(version)
              .digest('hex')}.json`
        )
      );
    await db.db
      .delete(indicateurDefinitionTable)
      .where(eq(indicateurDefinitionTable.identifiantReferentiel, reference));
    await app.close();
  });

  test('réserve la lecture, la vérification et la publication au super admin', async () => {
    const api = member.plans.plans.electrificationData;
    const grist = vi.spyOn(app.get(ReadElectrificationGristService), 'read');
    const laureatsSource = vi.spyOn(
      app.get(ReadElectrificationLaureatsService),
      'read'
    );
    await expect(
      api.prepare({ kind: 'catalogue', version: 'test' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      api.prepare({
        kind: 'laureats',
        version: 'test',
        validFrom: '2026-11-12T00:00:00.000Z',
      })
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(grist).not.toHaveBeenCalled();
    expect(laureatsSource).not.toHaveBeenCalled();
    await expect(api.get({ kind: 'laureats' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      api.verify({ kind: 'laureats', data: laureats() })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      api.publish({ kind: 'laureats', data: laureats() })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test.each([
    { client_id: 'cle-api-test' },
    { permissions: ['plans.read'] },
    { permissions: [] },
  ])(
    'refuse un jeton limité même si son utilisateur est super admin (%j)',
    async (claims) => {
      const router = await getTestRouter(app);
      const api = router.createCaller({
        user: {
          ...adminUser,
          jwtPayload: { ...adminUser.jwtPayload, ...claims },
        },
      }).plans.plans.electrificationData;
      await expect(
        api.prepare({
          kind: 'laureats',
          version: 'test',
          validFrom: '2026-11-12T00:00:00.000Z',
        })
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(api.get({ kind: 'laureats' })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(
        api.verify({ kind: 'laureats', data: laureats() })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(
        api.publish({ kind: 'laureats', data: laureats() })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  );

  test('vérifie sans publier et refuse les références métier incohérentes', async () => {
    const payload = catalogue();
    const api = admin.plans.plans.electrificationData;
    expect(await api.verify({ kind: 'catalogue', data: payload })).toEqual({
      valid: true,
      issues: [],
    });
    expect(await data.getCatalogue(payload.version)).toMatchObject({
      success: false,
      error: 'DATA_UNAVAILABLE',
    });
    payload.axes.push(payload.axes[0]);
    expect(
      await api.verify({ kind: 'catalogue', data: payload })
    ).toMatchObject({
      valid: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ location: 'catalogue.axes[11]' }),
      ]),
    });
    await expect(publish('catalogue', payload)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    const list = laureats();
    list.laureats.push(list.laureats[0]);
    expect(await api.verify({ kind: 'laureats', data: list })).toMatchObject({
      valid: false,
    });
    list.laureats = [{ reference: 'absent', collectiviteId: 2147483647 }];
    expect(await api.verify({ kind: 'laureats', data: list })).toMatchObject({
      valid: false,
      issues: [
        expect.objectContaining({ location: 'laureats[0].collectiviteId' }),
      ],
    });
  });

  test('contrôle les unités et périodicités des correspondances validées en base', async () => {
    const payload = catalogue();
    payload.fiches.indicateurs = [
      {
        code: 'compteur-test',
        type: 'quantitatif',
        validation: 'validated',
        identifiantReferentiel: reference,
        unite: 'Nombre',
        periodicite: 'annuelle',
      },
    ];
    const verify = () =>
      admin.plans.plans.electrificationData.verify({
        kind: 'catalogue',
        data: payload,
      });
    expect(await verify()).toMatchObject({ valid: false });
    await db.db.insert(indicateurDefinitionTable).values({
      identifiantReferentiel: reference,
      titre: 'Compteur synthétique',
      unite: 'Nombre',
      periodicite: 'annuelle',
    });
    expect(await verify()).toEqual({ valid: true, issues: [] });
    payload.fiches.indicateurs[0] = {
      ...payload.fiches.indicateurs[0],
      type: 'quantitatif',
      identifiantReferentiel: reference,
      unite: 'Autre unité',
      periodicite: 'annuelle',
    };
    expect(await verify()).toMatchObject({ valid: false });
  });

  test.each(['code', 'libellé'] as const)(
    'refuse une identité ambiguë avant publication : %s',
    async (identity) => {
      const payload = catalogue();
      const [first, second] = payload.engagements;
      second.libelleSource =
        identity === 'code'
          ? first.code.toLowerCase()
          : first.libelleSource.toUpperCase();
      second.axeNumero = first.axeNumero;
      const api = admin.plans.plans.electrificationData;

      expect(
        await api.verify({ kind: 'catalogue', data: payload })
      ).toMatchObject({
        valid: false,
        issues: expect.arrayContaining([
          expect.objectContaining({
            location: 'catalogue.engagements[1].libelleSource',
          }),
        ]),
      });
      await expect(publish('catalogue', payload)).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });

      // Un code peut désigner son propre engagement ; un libellé peut être partagé entre axes.
      if (identity === 'code') second.libelleSource = second.code;
      else second.axeNumero = payload.axes[1].numero;
      expect(await api.verify({ kind: 'catalogue', data: payload })).toEqual({
        valid: true,
        issues: [],
      });
    }
  );

  test.each(['cycle', 'unité', 'année', 'bornes'] as const)(
    'refuse des règles de cibles incohérentes avant publication : %s',
    async (scenario) => {
      const payload = catalogue();
      const engagement = payload.engagements.find(({ code }) => code === 'E07');
      assert(engagement);
      const [parent, child] = engagement.cibles;
      if (scenario === 'cycle') parent.reglesImport.plafondCible = child.key;
      if (scenario === 'unité') child.uniteImport = '%';
      if (scenario === 'année') child.reglesImport.annee = 2040;
      if (scenario === 'bornes') {
        child.reglesImport.minimum = 10;
        child.reglesImport.maximum = 5;
      }

      expect(
        await admin.plans.plans.electrificationData.verify({
          kind: 'catalogue',
          data: payload,
        })
      ).toMatchObject({ valid: false });
      await expect(publish('catalogue', payload)).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(await data.getCatalogue(payload.version)).toMatchObject({
        success: false,
        error: 'DATA_UNAVAILABLE',
      });
    }
  );

  test('active les nouvelles données sans redémarrage et conserve chaque version pour les imports en cours', async () => {
    const first = catalogue();
    await publish('catalogue', first);
    expect(await data.getCatalogue()).toEqual({ success: true, data: first });
    const second = structuredClone(first);
    second.version = randomUUID();
    second.axes[0].titre = 'Libellé corrigé';
    await publish('catalogue', second);
    expect(await data.getCatalogue()).toEqual({ success: true, data: second });
    expect(await data.getCatalogue(first.version)).toEqual({
      success: true,
      data: first,
    });
    expect(
      await admin.plans.plans.electrificationData.get({
        kind: 'catalogue',
        version: first.version,
      })
    ).toEqual(first);
    await publish('catalogue', first);
    expect(await data.getCatalogue()).toEqual({ success: true, data: first });
  });

  test.each(['HTTP', 'réseau'] as const)(
    'contextualise un échec de téléchargement %s sans exposer de données privées',
    async (scenario) => {
      const initial = catalogue();
      await publish('catalogue', initial);
      const path = `catalogue/versions/${createHash('sha256')
        .update(initial.version)
        .digest('hex')}.json`;
      const privateMessage =
        'https://storage.example.test/object?token=private-token contact@example.test';
      const fetch = globalThis.fetch;
      const download = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input, init) => {
          if (
            !String(input).endsWith(
              `/object/${electrificationStorageConfig.bucket}/${path}`
            )
          ) {
            return fetch(input, init);
          }
          if (scenario === 'réseau') {
            throw new TypeError(privateMessage, {
              cause: Object.assign(new Error(privateMessage), {
                code: 'ENOTFOUND',
              }),
            });
          }
          return Response.json(
            { code: 'AccessDenied', message: privateMessage },
            { status: 403 }
          );
        });
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});

      await expect(
        admin.plans.plans.electrificationData.get({ kind: 'catalogue' })
      ).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: 'download',
          kind: 'catalogue',
          bucket: electrificationStorageConfig.bucket,
          path,
          ...(scenario === 'HTTP'
            ? {
                errorType: 'StorageUnknownError',
                httpStatus: 403,
                storageCode: 'AccessDenied',
              }
            : { errorType: 'StorageUnknownError', causeCode: 'ENOTFOUND' }),
        })
      );
      const logged = JSON.stringify(log.mock.calls);
      expect(logged).not.toContain('private-token');
      expect(logged).not.toContain('contact@example.test');
      expect(logged).not.toContain('storage.example.test');

      download.mockRestore();
      expect(
        await admin.plans.plans.electrificationData.get({ kind: 'catalogue' })
      ).toEqual(initial);
    }
  );

  test('publie les lauréats indépendamment et réévalue immédiatement la liste courante', async () => {
    const check = () =>
      app
        .get(CheckElectrificationEligibilityService)
        .check({ collectiviteId }, { user: memberUser });
    const first = laureats();
    await publish('laureats', first);
    expect(await data.getLaureats()).toEqual({ success: true, data: first });
    expect(await check()).toMatchObject({
      success: true,
      data: { eligible: true, provenance: { version: first.version } },
    });
    const second = { ...first, version: randomUUID(), laureats: [] };
    await publish('laureats', second);
    expect(await data.getLaureats()).toEqual({ success: true, data: second });
    expect(await check()).toMatchObject({
      success: true,
      data: { eligible: false, provenance: { version: second.version } },
    });
    expect(await data.getLaureats(first.version)).toEqual({
      success: true,
      data: first,
    });
  });

  test.each(['catalogue', 'laureats'] as const)(
    'sérialise la publication concurrente de contenus différents pour une même version de %s',
    async (kind) => {
      const first = kind === 'catalogue' ? catalogue() : laureats();
      const other = structuredClone(first);
      if ('axes' in other) other.axes[0].titre = 'Contenu concurrent';
      else other.source = 'Source concurrente';
      const save = vi.spyOn(storage, 'saveInStorage');
      const outcomes = await Promise.allSettled([
        publish(kind, first),
        publish(kind, other),
      ]);
      expect(
        outcomes.filter(({ status }) => status === 'fulfilled')
      ).toHaveLength(1);
      expect(
        outcomes.find(({ status }) => status === 'rejected')
      ).toMatchObject({
        reason: { code: 'CONFLICT' },
      });
      expect(save.mock.calls.every(([args]) => args.upsert === false)).toBe(
        true
      );
      const winner = outcomes[0].status === 'fulfilled' ? first : other;
      expect(
        await admin.plans.plans.electrificationData.get({
          kind,
          version: first.version,
        })
      ).toEqual(winner);
      expect(await admin.plans.plans.electrificationData.get({ kind })).toEqual(
        winner
      );
    }
  );

  test.each([false, true])(
    'un upload tardif ne remplace pas une publication plus récente (restauration : %s)',
    async (restoreInitial) => {
      const initial = catalogue();
      await publish('catalogue', initial);
      const slow = catalogue();
      const recent = catalogue();
      let release!: () => void;
      let started!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      const uploading = new Promise<void>((resolve) => {
        started = resolve;
      });
      const save = storage.saveInStorage.bind(storage);
      vi.spyOn(storage, 'saveInStorage').mockImplementation(async (args) => {
        if (args.metadata?.version === slow.version) {
          started();
          await pending;
        }
        return save(args);
      });
      const first = publish('catalogue', slow).then(
        (value) => ({ value }),
        (error: unknown) => ({ error })
      );
      try {
        await uploading;
        await publish('catalogue', recent);
        if (restoreInitial) await publish('catalogue', initial);
      } finally {
        release();
        await first;
      }
      expect(await first).toMatchObject({ error: { code: 'CONFLICT' } });
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: restoreInitial ? initial : recent,
      });
      expect(await data.getCatalogue(slow.version)).toEqual({
        success: true,
        data: slow,
      });
    }
  );

  test('conserve la sélection active si son remplacement échoue, puis permet la reprise de publication', async () => {
    const first = catalogue();
    await publish('catalogue', first);
    const second = catalogue();
    const spy = failActivationOnce(db);
    await expect(publish('catalogue', second)).rejects.toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
    });
    expect(await data.getCatalogue()).toEqual({ success: true, data: first });
    spy.mockRestore();
    await publish('catalogue', second);
    expect(await data.getCatalogue()).toEqual({ success: true, data: second });
  });

  describe('Préparation depuis les sources métier', () => {
    const catalogueDocumentId = 'test-catalogue-document';
    const catalogueUrl = `https://grist.numerique.gouv.fr/${catalogueDocumentId}`;
    const referenceSource =
      electrificationGristConfig.catalogue.indicateurReferenceSource;
    const testReference = and(
      eq(indicateurReferenceExterneTable.source, referenceSource),
      eq(indicateurReferenceExterneTable.codeExterne, 'test-indicateur')
    );

    beforeEach(async () => {
      const engagementSource = eq(
        indicateurReferenceExterneTable.source,
        electrificationGristConfig.catalogue.engagementReferenceSource
      );
      const saved = await db.db
        .select()
        .from(indicateurReferenceExterneTable)
        .where(engagementSource);
      await db.db
        .delete(indicateurReferenceExterneTable)
        .where(engagementSource);
      await db.db.insert(indicateurReferenceExterneTable).values(
        buildElectrificationReferencesFixture(catalogueUrl).map((row) => ({
          ...row,
          version: 'test',
        }))
      );
      onTestFinished(async () => {
        await db.db
          .delete(indicateurReferenceExterneTable)
          .where(engagementSource);
        if (saved.length)
          await db.db.insert(indicateurReferenceExterneTable).values(saved);
      });
      await db.db.insert(indicateurReferenceExterneTable).values({
        source: referenceSource,
        codeExterne: 'test-indicateur',
        lienSource: catalogueUrl,
        version: 'test-pending',
      });
      onTestFinished(async () => {
        await db.db
          .delete(indicateurReferenceExterneTable)
          .where(testReference);
      });
      for (const container of [app, syncApp]) {
        const config = container.get(ConfigurationService);
        const get = ConfigurationService.prototype.get.bind(config);
        vi.spyOn(config, 'get').mockImplementation((key) =>
          key === 'ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID'
            ? laureatsDocumentId
            : get(key)
        );
      }
    });
    const sourceTables = () => ({
      Axes: electrificationCatalogueFixture.axes.map((a) => {
        const source = gristAxes.records.find(({ id }) => id === a.numero);
        assert(source);
        return {
          id: a.numero,
          fields: { ...source.fields, Titre: a.titre },
        };
      }),
      Sous_axes: [
        { id: 1, fields: { Numero: '1.1', Titre: 'Sous-axe test', Axe: 1 } },
      ],
      Actions: [
        {
          id: 1,
          fields: {
            Numero: '1.1.1',
            Titre: 'Titre actualisé',
            Descriptif: 'Description actualisée',
            Axe: 1,
            Sous_axe: 1,
            Sous_actions: ['L', 42],
            Indicateurs: ['L', 1],
            Ressources: ['L', 1],
          },
        },
      ],
      Sous_actions: [
        {
          id: 42,
          fields: {
            Titre: 'Sous-action actualisée',
            Description: null,
            Action: 1,
            Ordre: 2,
          },
        },
      ],
      Indicateurs: [
        {
          id: 1,
          fields: {
            Code: 'test-indicateur',
            Unite: 'Nombre',
            Frequence: 'Annuelle',
          },
        },
      ],
      Ressources: [
        {
          id: 1,
          fields: {
            Nom: 'Aide actualisée',
            Site_web: 'https://example.com/aide',
          },
        },
      ],
    });

    const mockGrist = (
      tables = sourceTables(),
      revisionChanged = false,
      revision = 'stable',
      documentId = catalogueDocumentId
    ) => {
      const fetch = globalThis.fetch;
      let reads = 0;
      return vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input, init) => {
          const url = String(input);
          if (
            !url.startsWith(
              `https://grist.numerique.gouv.fr/api/docs/${documentId}`
            )
          ) {
            if (url.includes('grist.numerique.gouv.fr'))
              throw new Error(`Unexpected Grist document: ${url}`);
            return fetch(input, init);
          }
          if (url.endsWith('/states'))
            return Response.json({
              states: [{ h: revisionChanged ? String(reads++) : revision }],
            });
          const table = url.match(
            /\/tables\/V1_3_(.+)\/records$/
          )?.[1] as keyof typeof tables;
          if (!tables[table])
            throw new Error(`Table de test inconnue : ${url}`);
          return Response.json({ records: tables[table] });
        });
    };

    const laureatColumns = [
      { id: 'code_interne', fields: { label: 'Code territoire' } },
      { id: 'identifiant_interne', fields: { label: 'Identifiant public' } },
      { id: 'nature_interne', fields: { label: 'Nature du périmètre' } },
    ];
    const mockLaureats = (
      rows: Record<string, unknown>[],
      { changed = false, status = 200, columns = laureatColumns } = {}
    ) => {
      const fetch = globalThis.fetch;
      let reads = 0;
      return vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input, init) => {
          const url = String(input);
          if (
            !url.startsWith(
              `https://grist.numerique.gouv.fr/api/docs/${laureatsDocumentId}`
            )
          ) {
            if (url.includes('grist.numerique.gouv.fr'))
              throw new Error(`Unexpected Grist document: ${url}`);
            return fetch(input, init);
          }
          if (status !== 200) return new Response('', { status });
          if (url.endsWith('/states'))
            return Response.json({
              states: [{ h: changed ? String(reads++) : 'revision-laureats' }],
            });
          if (url.endsWith('/tables/Territoires/columns'))
            return Response.json({ columns });
          if (!url.endsWith('/tables/Territoires/records'))
            throw new Error('Unexpected Grist table');
          return Response.json({
            records: rows.map((fields, index) => ({
              id: index + 1,
              fields: Object.fromEntries(
                Object.entries(fields).map(([label, value]) => [
                  laureatColumns.find((column) => column.fields.label === label)
                    ?.id ?? label,
                  value,
                ])
              ),
            })),
          });
        });
    };
    const sourceLaureat = () => ({
      'Code territoire': 'reference-stable',
      'Identifiant public': siren,
      'Nature du périmètre': 'EPCI',
    });
    const laureatsInput = () => ({
      kind: 'laureats' as const,
      version: randomUUID(),
      validFrom: '2026-11-12T00:00:00.000Z',
    });
    const auditContext = {
      publishedBy: 'github:test-operator',
      workflowRun: 'https://github.com/test/repo/actions/runs/123',
    };

    const publishReferences = async (
      codes: string[],
      source: string = electrificationGristConfig.catalogue
        .indicateurReferenceSource,
      unite = 'nb',
      periodicite: typeof sampleImportIndicateurDefinition.periodicite = 'annuelle'
    ) => {
      const definitions = codes.map(() => ({
        ...sampleImportIndicateurDefinition,
        identifiantReferentiel: `reference_${randomUUID()}`,
        unite,
        periodicite,
        categories: [],
        thematiques: [],
        parents: null,
        valeurCalcule: null,
      }));
      const existing = await db.db
        .select()
        .from(indicateurReferenceExterneTable)
        .where(
          eq(
            indicateurReferenceExterneTable.source,
            electrificationGristConfig.catalogue.engagementReferenceSource
          )
        );
      const pending = buildElectrificationReferencesFixture(
        catalogueUrl
      ).filter(
        (row) =>
          !existing.some(
            (old) =>
              old.codeExterne === row.codeExterne && old.indicateurId !== null
          ) && !(row.source === source && codes.includes(row.codeExterne))
      );
      const imported = await app
        .get(ImportIndicateurDefinitionService)
        .upsertIndicateurDefinitions(
          definitions,
          [],
          [
            ...pending,
            ...codes.map((codeExterne, index) => ({
              source,
              codeExterne,
              lienSource: catalogueUrl,
              identifiantReferentiel: definitions[index].identifiantReferentiel,
            })),
          ]
        );
      const ids = imported.definitions
        .filter((definition) =>
          definitions.some(
            (candidate) =>
              candidate.identifiantReferentiel ===
              definition.identifiantReferentiel
          )
        )
        .map(({ id }) => id);
      onTestFinished(async () => {
        for (const id of ids)
          await db.db
            .delete(indicateurDefinitionTable)
            .where(eq(indicateurDefinitionTable.id, id));
      });
      return definitions;
    };

    test('suit le document publié même sans mapping TeT, en conservant les versions précédentes', async () => {
      const initial = catalogue();
      await publish('catalogue', initial);
      const nextDocumentId = 'replacement-catalogue';
      const nextUrl = `https://grist.numerique.gouv.fr/o/test/${nextDocumentId}/Catalogue/p/86`;
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({ lienSource: nextUrl })
        .where(
          or(
            testReference,
            eq(
              indicateurReferenceExterneTable.source,
              electrificationGristConfig.catalogue.engagementReferenceSource
            )
          )
        );
      const read = mockGrist(sourceTables(), false, 'stable', nextDocumentId);
      const prepared = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(prepared).toMatchObject({
        valid: true,
        data: {
          source: `https://grist.numerique.gouv.fr/${nextDocumentId}`,
          fiches: {
            indicateurs: [
              {
                code: 'test-indicateur',
                validation: 'pending',
                identifiantReferentiel: null,
              },
            ],
          },
        },
      });
      const sourceCalls = read.mock.calls.filter(([url]) =>
        String(url).includes('grist.numerique.gouv.fr')
      );
      expect(sourceCalls).toHaveLength(8);
      expect(
        sourceCalls.every(([url]) =>
          String(url).includes(`/api/docs/${nextDocumentId}/`)
        )
      ).toBe(true);
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: initial,
      });
      const candidate = await sync.sync('catalogue', true, auditContext);
      expect(candidate).toMatchObject({
        success: true,
        data: {
          source: `https://grist.numerique.gouv.fr/${nextDocumentId}`,
          published: true,
        },
      });
      if (!candidate.success) throw new Error('Missing publication');
      versions.push({ kind: 'catalogue', version: candidate.data.version });
      expect(
        await admin.plans.plans.electrificationData.get({
          kind: 'catalogue',
          version: initial.version,
        })
      ).toEqual(initial);
      read.mockRestore();
      // Une adresse différente produit une nouvelle version, même à contenu métier identique.
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({ lienSource: catalogueUrl })
        .where(
          or(
            testReference,
            eq(
              indicateurReferenceExterneTable.source,
              electrificationGristConfig.catalogue.engagementReferenceSource
            )
          )
        );
      mockGrist();
      const otherDocument = await sync.sync('catalogue', false, auditContext);
      expect(otherDocument.success).toBe(true);
      if (!otherDocument.success) throw new Error('Missing preview');
      expect(otherDocument.data.version).not.toBe(candidate.data.version);
    });

    test('accepte plusieurs pages du même document pour les deux espaces de références', async () => {
      const engagementSource =
        electrificationGristConfig.catalogue.engagementReferenceSource;
      const testReference = and(
        eq(indicateurReferenceExterneTable.source, engagementSource),
        eq(indicateurReferenceExterneTable.codeExterne, 'E01.principale')
      );
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({
          lienSource: `https://grist.numerique.gouv.fr/o/test/${catalogueDocumentId}/Autre-page/p/7`,
        })
        .where(testReference);
      const read = mockGrist();
      const prepared = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(prepared.valid).toBe(true);
      read.mockClear();
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({ lienSource: 'https://grist.numerique.gouv.fr/another-document' })
        .where(testReference);
      await expect(
        admin.plans.plans.electrificationData.prepare({
          kind: 'catalogue',
          version: randomUUID(),
        })
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expect(
        read.mock.calls.filter(([url]) =>
          String(url).includes('grist.numerique.gouv.fr')
        )
      ).toEqual([]);
    });

    test('refuse une adresse absente ou inaccessible sans repli sur un ancien document', async () => {
      const initial = catalogue();
      await publish('catalogue', initial);
      const read = mockGrist();
      await db.db
        .delete(indicateurReferenceExterneTable)
        .where(
          or(
            testReference,
            eq(
              indicateurReferenceExterneTable.source,
              electrificationGristConfig.catalogue.engagementReferenceSource
            )
          )
        );
      expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
        success: false,
        error: 'SOURCE_NOT_CONFIGURED',
      });
      expect(
        read.mock.calls.filter(([url]) =>
          String(url).includes('grist.numerique.gouv.fr')
        )
      ).toEqual([]);
      await db.db.insert(indicateurReferenceExterneTable).values({
        source: referenceSource,
        codeExterne: 'test-indicateur',
        version: 'test',
        lienSource: 'https://grist.numerique.gouv.fr/inaccessible-document',
      });
      expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
        success: false,
        error: 'SOURCE_UNAVAILABLE',
      });
      const sourceCalls = read.mock.calls.filter(([url]) =>
        String(url).includes('grist.numerique.gouv.fr')
      );
      expect(sourceCalls).toHaveLength(1);
      expect(String(sourceCalls[0][0])).toContain('/inaccessible-document/');
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: initial,
      });
    });

    test('exige la configuration du document des lauréats avant toute lecture Grist', async () => {
      const read = mockLaureats([sourceLaureat()]);
      const config = syncApp.get(ConfigurationService);
      const get = ConfigurationService.prototype.get.bind(config);
      vi.spyOn(config, 'get').mockImplementation((key) =>
        key === 'ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID'
          ? undefined
          : get(key)
      );
      expect(await sync.sync('laureats', false, auditContext)).toMatchObject({
        success: false,
        error: 'SOURCE_NOT_CONFIGURED',
      });
      expect(read).not.toHaveBeenCalled();
    });

    test('prépare le catalogue depuis les références publiées et conserve les compléments TeT', async () => {
      const initial = catalogue();
      initial.source = catalogueUrl;
      initial.fiches.actions = [
        {
          code: '1.1.1',
          validation: 'validated',
          axeNumero: 1,
          sousAxeNumero: '1.1',
          champs: {
            titre: 'Ancien titre',
            description: 'Ancienne description',
            objectifs: 'Objectif complémentaire TeT',
          },
          sousActions: [],
          indicateurCodes: [],
          aides: [],
        },
      ];
      initial.fiches.indicateurs = [
        {
          code: 'test-indicateur',
          type: 'booleen',
          titre: 'Jalon validé',
          validation: 'validated',
        },
      ];
      await publish('catalogue', initial);
      const [definition] = await publishReferences(['test-indicateur']);
      mockGrist();
      const version = randomUUID();
      const prepared = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version,
      });
      expect(prepared).toMatchObject({
        valid: true,
        issues: [],
        data: {
          version,
          fiches: {
            indicateurs: [
              {
                code: 'test-indicateur',
                type: 'quantitatif',
                validation: 'validated',
                identifiantReferentiel: definition.identifiantReferentiel,
                unite: 'nb',
                periodicite: 'annuelle',
              },
            ],
            actions: [
              {
                code: '1.1.1',
                champs: {
                  titre: 'Titre actualisé',
                  description: 'Description actualisée',
                  objectifs: 'Objectif complémentaire TeT',
                },
                sousActions: [
                  {
                    code: 'sous-action-042',
                    champs: { titre: 'Sous-action actualisée' },
                  },
                ],
                aides: [
                  { titre: 'Aide actualisée', url: 'https://example.com/aide' },
                ],
              },
            ],
          },
        },
      });
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: initial,
      });
      expect(await data.getCatalogue(version)).toMatchObject({
        success: false,
        error: 'DATA_UNAVAILABLE',
      });
      await publish('catalogue', prepared.data);
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: prepared.data,
      });
      expect(await data.getCatalogue(initial.version)).toEqual({
        success: true,
        data: initial,
      });
    });

    test('lit les engagements Grist et résout leurs cibles depuis leur source de références dédiée', async () => {
      const initial = catalogue();
      await publish('catalogue', initial);
      const tables = sourceTables();
      tables.Axes[0].fields.Code_signe = ' E02 + E01 ';
      tables.Axes[3].fields.Parametre_signe = 'Étudier le réseau (non chiffré)';
      tables.Axes[6].fields.Parametre_signe =
        'Identifier ___ site clés en main';
      tables.Axes[6].fields.Titre = 'Recharge des poids lourds';
      // Un même code dans une autre source ne valide pas une cible d'engagement.
      await publishReferences(['E01.principale']);
      const [definition] = await publishReferences(
        ['E01.principale'],
        electrificationGristConfig.catalogue.engagementReferenceSource,
        '%'
      );
      const bornes = await publishReferences(
        ['E07.total', 'E07.rapides'],
        electrificationGristConfig.catalogue.engagementReferenceSource,
        'Nombre de bornes'
      );
      mockGrist(tables);
      const prepared = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(prepared.valid).toBe(true);
      const result = prepared.data as ElectrificationConfig;
      expect(result.engagements).toHaveLength(12);
      expect(result.engagements).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'E01',
            libelleSource:
              "Électrifier d'ici 2030 ___ % des logements chauffés au fioul",
            cibles: [
              expect.objectContaining({
                key: 'principale',
                identifiantReferentiel: definition.identifiantReferentiel,
                unite: '%',
                uniteImport: '%',
                periodicite: 'annuelle',
                validation: 'validated',
                reglesImport: expect.objectContaining({
                  annee: 2030,
                  maximum: 100,
                }),
              }),
            ],
          }),
          expect.objectContaining({
            code: 'E02',
            libelleSource:
              "Électrifier d'ici 2030 ___ % des logements chauffés au gaz",
            cibles: [expect.objectContaining({ validation: 'pending' })],
          }),
          expect.objectContaining({
            code: 'E03',
            actionTitre: 'Étudier le réseau',
            cibles: [],
          }),
          expect.objectContaining({
            code: 'E07',
            cibles: [
              expect.objectContaining({
                key: 'total',
                identifiantReferentiel: bornes[0].identifiantReferentiel,
                uniteImport: 'bornes',
                validation: 'validated',
              }),
              expect.objectContaining({
                key: 'rapides',
                identifiantReferentiel: bornes[1].identifiantReferentiel,
                validation: 'validated',
                reglesImport: expect.objectContaining({
                  plafondCible: 'total',
                }),
              }),
            ],
          }),
          expect.objectContaining({
            code: 'E10',
            cibles: [
              expect.objectContaining({
                uniteImport: 'MWh',
                reglesImport: expect.objectContaining({
                  annee: 2030,
                  maximum: null,
                  unites: ['MWh'],
                }),
              }),
            ],
          }),
          expect.objectContaining({
            code: 'E12',
            actionTitre: 'Recharge des poids lourds',
            cibles: [],
          }),
        ])
      );
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: initial,
      });
      await publish('catalogue', prepared.data);
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({ indicateurId: null })
        .where(
          and(
            eq(
              indicateurReferenceExterneTable.source,
              electrificationGristConfig.catalogue.engagementReferenceSource
            ),
            eq(indicateurReferenceExterneTable.codeExterne, 'E01.principale')
          )
        );
      const next = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(next.valid).toBe(true);
      expect(
        (next.data as ElectrificationConfig).engagements.find(
          ({ code }) => code === 'E01'
        )?.cibles
      ).toEqual([
        {
          ...result.engagements[0].cibles[0],
          key: 'principale',
          identifiantReferentiel: null,
          unite: null,
          periodicite: null,
          validation: 'pending',
        },
      ]);
      expect(await data.getCatalogue(prepared.data.version)).toEqual({
        success: true,
        data: prepared.data,
      });
    });

    test.each(['bâtiments scolaires', 'SCOLAIRES'])(
      'publie de nouveaux codes et cibles Grist sans mapping obligatoire : %s',
      async (qualifier) => {
        const tables = sourceTables();
        tables.Axes.push({
          id: 13,
          fields: {
            Numero: 13,
            Titre: 'Rénovation',
            Code_signe: 'E42',
            Parametre_signe: `Rénover d'ici 2040 ___ bâtiments, dont ___ ${qualifier}`,
          },
        });
        const [definition] = await publishReferences(
          ['E42.total'],
          electrificationGristConfig.catalogue.engagementReferenceSource,
          'nb'
        );
        mockGrist(tables);

        const prepared = await admin.plans.plans.electrificationData.prepare({
          kind: 'catalogue',
          version: randomUUID(),
        });

        expect(prepared.valid).toBe(true);
        expect(
          (prepared.data as ElectrificationConfig).engagements
        ).toContainEqual({
          code: 'E42',
          axeNumero: 13,
          libelleSource: tables.Axes.at(-1)?.fields.Parametre_signe,
          actionTitre: null,
          cibles: [
            expect.objectContaining({
              key: 'total',
              identifiantReferentiel: definition.identifiantReferentiel,
              unite: 'nb',
              uniteImport: 'bâtiments',
              validation: 'validated',
              reglesImport: expect.objectContaining({
                annee: 2040,
                minimum: 0,
                maximum: null,
                plafondCible: null,
              }),
            }),
            expect.objectContaining({
              key:
                qualifier === 'SCOLAIRES' ? 'scolaires' : 'batiments-scolaires',
              libelleSource: qualifier,
              identifiantReferentiel: null,
              uniteImport: 'bâtiments',
              validation: 'pending',
              reglesImport: expect.objectContaining({
                annee: 2040,
                plafondCible: 'total',
              }),
            }),
          ],
        });
        await publish('catalogue', prepared.data);
        expect(await data.getCatalogue()).toEqual({
          success: true,
          data: prepared.data,
        });
      }
    );

    test('refuse une cible dont la définition TeT publiée n’est pas annuelle', async () => {
      const initial = catalogue();
      await publish('catalogue', initial);
      await publishReferences(
        ['E01.principale'],
        electrificationGristConfig.catalogue.engagementReferenceSource,
        '%',
        'trimestrielle'
      );
      mockGrist();

      const prepared = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });

      expect(prepared).toMatchObject({
        valid: false,
        issues: [
          expect.objectContaining({ location: 'engagements[0].cibles[0]' }),
        ],
      });
      await expect(publish('catalogue', prepared.data)).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
      expect(await data.getCatalogue()).toEqual({
        success: true,
        data: initial,
      });
    });

    test.each([
      'colonne absente',
      'code sans définition',
      'code dupliqué',
      'code vide',
      'engagement absent',
    ] as const)(
      'refuse les engagements Grist invalides : %s',
      async (scenario) => {
        const initial = catalogue();
        await publish('catalogue', initial);
        const tables = sourceTables();
        if (scenario === 'colonne absente')
          Reflect.deleteProperty(tables.Axes[0].fields, 'Code_signe');
        if (scenario === 'code sans définition')
          tables.Axes[0].fields.Code_signe = 'E99';
        if (scenario === 'code dupliqué')
          tables.Axes[0].fields.Code_signe = 'E01+E01+E02';
        if (scenario === 'code vide')
          tables.Axes[0].fields.Code_signe = 'E01++E02';
        if (scenario === 'engagement absent')
          tables.Axes[0].fields.Code_signe = 'E01';
        mockGrist(tables);
        expect(await sync.sync('catalogue', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_SOURCE',
        });
        expect(await data.getCatalogue()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test.each([
      ['E07+E99', "Installer d'ici 2030 ___ bornes et ___ écoles"],
      ['E07', "Installer d'ici 2030 ___ bornes (E07) et ___ écoles (E99)"],
      ['E07', "Installer d'ici 2030 ___ bornes, dont ___ rapides en 2040"],
      ['E07', "Installer d'ici 2030 ___ bornes et ___ rapides"],
      ['E07', "Installer d'ici demain ___ bornes"],
      ['E07', "Installer d'ici 2030 ___ bornes, dont ___ % rapides"],
      ['E07', "Installer d'ici 2030 ___ bornes, dont ___ kW rapides"],
    ])(
      'conserve le catalogue actif si Grist contient une formulation ambiguë : %s / %s',
      async (code, label) => {
        const initial = catalogue();
        await publish('catalogue', initial);
        const tables = sourceTables();
        const axe = tables.Axes.find(
          ({ fields }) => fields.Code_signe === 'E07'
        );
        assert(axe);
        Object.assign(axe.fields, { Code_signe: code, Parametre_signe: label });
        mockGrist(tables);

        expect(await sync.sync('catalogue', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_SOURCE',
        });
        expect(await data.getCatalogue()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test.each(['E07.inconnue', 'E03.principale', 'E123.principale', 'E07'])(
      "refuse une référence de cible non déclarée par l'engagement : %s",
      async (code) => {
        const initial = catalogue();
        await publish('catalogue', initial);
        await publishReferences(
          [code],
          electrificationGristConfig.catalogue.engagementReferenceSource
        );
        mockGrist();
        expect(await sync.sync('catalogue', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_SOURCE',
        });
        expect(await data.getCatalogue()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test('conserve l’identité d’une sous-action renommée, déplacée et réordonnée', async () => {
      await publish('catalogue', catalogue());
      const tables = sourceTables();
      mockGrist(tables);
      const first = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      const sousAction = (first.data as ElectrificationConfig).fiches
        .actions?.[0].sousActions[0];
      if (!sousAction)
        throw new Error('Sous-action attendue dans le catalogue préparé');
      sousAction.champs.objectifs = 'Objectif complémentaire TeT';
      await publish('catalogue', first.data);
      tables.Actions.push({
        id: 2,
        fields: { ...tables.Actions[0].fields, Numero: '1.1.2' },
      });
      tables.Actions[0].fields.Sous_actions = ['L'];
      tables.Sous_actions[0].fields.Action = 2;
      tables.Sous_actions[0].fields.Titre = 'Nouveau titre';
      tables.Sous_actions[0].fields.Ordre = 0;
      const next = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(next).toMatchObject({
        valid: true,
        data: {
          fiches: {
            actions: [
              { code: '1.1.1', sousActions: [] },
              {
                code: '1.1.2',
                sousActions: [
                  {
                    code: 'sous-action-042',
                    champs: {
                      titre: 'Nouveau titre',
                      objectifs: 'Objectif complémentaire TeT',
                    },
                  },
                ],
              },
            ],
          },
        },
      });
    });

    test('garde les nouveaux indicateurs en attente sans déduire une correspondance TeT', async () => {
      await publish('catalogue', catalogue());
      const tables = sourceTables();
      tables.Indicateurs[0].fields.Unite = '% et nb';
      tables.Indicateurs[0].fields.Frequence = 'Ponctuelle (une fois)';
      mockGrist(tables);
      expect(
        await admin.plans.plans.electrificationData.prepare({
          kind: 'catalogue',
          version: randomUUID(),
        })
      ).toMatchObject({
        valid: true,
        data: {
          fiches: {
            indicateurs: [
              {
                validation: 'pending',
                identifiantReferentiel: null,
                unite: null,
                periodicite: null,
              },
            ],
          },
        },
      });
    });

    test.each([
      'reference-absente',
      'revision-modifiee',
      'format-invalide',
      'catalogue-vide',
    ] as const)(
      'refuse le Grist %s sans modifier la version active',
      async (scenario) => {
        const initial = catalogue();
        await publish('catalogue', initial);
        const tables = sourceTables();
        if (scenario === 'reference-absente')
          tables.Actions[0].fields.Ressources = ['L', 9999];
        if (scenario === 'format-invalide') tables.Axes[0].fields.Numero = -1;
        if (scenario === 'catalogue-vide') tables.Actions = [];
        mockGrist(tables, scenario === 'revision-modifiee');
        await expect(
          admin.plans.plans.electrificationData.prepare({
            kind: 'catalogue',
            version: randomUUID(),
          })
        ).rejects.toMatchObject({
          code: scenario === 'revision-modifiee' ? 'CONFLICT' : 'BAD_REQUEST',
        });
        expect(await data.getCatalogue()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test('prépare les lauréats Grist, ignore les colonnes privées et conserve le contenu relu', async () => {
      const initial = laureats();
      await publish('laureats', initial);
      const rows = [
        sourceLaureat(),
        {
          'Code territoire': 'groupement-sans-porteur',
          'Identifiant public': '',
          'Nature du périmètre': 'Groupement de collectivités',
          Contact: 'privé',
        },
      ];
      const read = mockLaureats(rows);
      const input = laureatsInput();
      const prepared = await admin.plans.plans.electrificationData.prepare(
        input
      );
      expect(prepared).toEqual({
        valid: true,
        issues: [],
        sourceRevision: 'revision-laureats',
        excluded: 1,
        data: {
          version: input.version,
          validFrom: input.validFrom,
          validUntil: null,
          source: `https://grist.numerique.gouv.fr/${laureatsDocumentId}`,
          laureats: [{ reference: 'reference-stable', collectiviteId }],
        },
      });
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: initial,
      });
      rows[0] = {
        ...sourceLaureat(),
        'Code territoire': 'modifié-après-relecture',
      };
      read.mockClear();
      await publish('laureats', prepared.data);
      expect(
        read.mock.calls.filter(([url]) =>
          String(url).includes('grist.numerique.gouv.fr')
        )
      ).toHaveLength(0);
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: prepared.data,
      });
    });

    const verifySync = async (kind: ElectrificationDataKind) => {
      const result = await sync.sync(kind, false, auditContext);
      expect(result.success).toBe(true);
      if (!result.success) throw new Error(result.error);
      const existing =
        kind === 'catalogue'
          ? await data.getCatalogue(result.data.version)
          : await data.getLaureats(result.data.version);
      if (!existing.success && existing.error === 'DATA_UNAVAILABLE') {
        versions.push({ kind, version: result.data.version });
      }
      return result.data;
    };

    const activeMetadata = async (kind: ElectrificationDataKind) => {
      const [active] = await db.db
        .select()
        .from(selectionTable)
        .where(eq(selectionTable.kind, kind));
      return active?.metadata;
    };

    test.each(['catalogue', 'laureats'] as const)(
      'refuse une préparation fondée sur une sélection remplacée avant publication (%s)',
      async (kind) => {
        await publish(kind, kind === 'catalogue' ? catalogue() : laureats());
        if (kind === 'catalogue') mockGrist();
        else mockLaureats([sourceLaureat()]);
        const newer = kind === 'catalogue' ? catalogue() : laureats();
        const preparation = syncApp.get(PrepareElectrificationDataService);
        const prepare = preparation.prepareForSync.bind(preparation);
        vi.spyOn(preparation, 'prepareForSync').mockImplementationOnce(
          async (kind) => {
            const candidate = await prepare(kind);
            expect(candidate.success && candidate.data.valid).toBe(true);
            await publish(kind, newer);
            return candidate;
          }
        );
        expect(await sync.sync(kind, true, auditContext)).toEqual({
          success: false,
          error: 'PUBLICATION_CONFLICT',
        });
        expect(
          await (kind === 'catalogue'
            ? data.getCatalogue()
            : data.getLaureats())
        ).toEqual({ success: true, data: newer });
      }
    );

    test('le workflow calcule la version, date la première publication et ne réécrit pas un contenu inchangé', async () => {
      const initial = laureats();
      await publish('laureats', initial);
      const rows = [sourceLaureat()];
      mockLaureats(rows);
      const syncStorage = syncApp.get(SupabaseService);
      const save = vi.spyOn(syncStorage, 'saveInStorage');
      const preview = await verifySync('laureats');
      expect(preview).toMatchObject({
        published: false,
        status: 'verified',
        count: 1,
      });
      expect(save).not.toHaveBeenCalled();
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: initial,
      });
      expect(await data.getLaureats(preview.version)).toMatchObject({
        success: false,
        error: 'DATA_UNAVAILABLE',
      });

      const before = new Date().toISOString();
      expect(await sync.sync('laureats', true, auditContext)).toMatchObject({
        success: true,
        data: {
          version: preview.version,
          published: true,
          status: 'published',
        },
      });
      const published = await data.getLaureats();
      if (!published.success) throw new Error(published.error);
      expect(published.data.validFrom >= before).toBe(true);
      expect(published.data.validFrom <= new Date().toISOString()).toBe(true);
      const metadata = await activeMetadata('laureats');
      expect(metadata).toMatchObject({
        ...auditContext,
        sourceRevision: 'revision-laureats',
        publishedAt: published.data.validFrom,
      });
      save.mockClear();
      expect(
        await sync.sync('laureats', true, {
          ...auditContext,
          workflowRun: 'https://github.com/test/repo/actions/runs/456',
        })
      ).toMatchObject({
        success: true,
        data: {
          version: preview.version,
          published: false,
          status: 'unchanged',
        },
      });
      expect(save).not.toHaveBeenCalled();
      expect(await activeMetadata('laureats')).toEqual(metadata);
      expect(await data.getLaureats()).toEqual(published);

      // Une correction métier crée automatiquement une autre version ; le retour au contenu
      // initial réactive sa version et sa première date, sans réécrire son objet immuable.
      rows[0]['Code territoire'] = 'autre-contenu';
      const next = await verifySync('laureats');
      expect(next.version).not.toBe(preview.version);
      expect(await sync.sync('laureats', true, auditContext)).toMatchObject({
        success: true,
        data: { version: next.version },
      });
      rows[0]['Code territoire'] = 'reference-stable';
      save.mockClear();
      expect(await sync.sync('laureats', true, auditContext)).toMatchObject({
        success: true,
        data: { version: preview.version },
      });
      expect(save).not.toHaveBeenCalled();
      expect(await data.getLaureats()).toEqual(published);
    });

    test('conserve la première date après un échec d’activation et sérialise les reruns concurrents', async () => {
      const initial = laureats();
      await publish('laureats', initial);
      mockLaureats([
        { ...sourceLaureat(), 'Code territoire': 'reprise-publication' },
      ]);
      const preview = await verifySync('laureats');
      const syncStorage = syncApp.get(SupabaseService);
      const failActivation = failActivationOnce(syncApp.get(DatabaseService));
      expect(await sync.sync('laureats', true, auditContext)).toEqual({
        success: false,
        error: 'STORAGE_ERROR',
      });
      const stored = await data.getLaureats(preview.version);
      expect(stored.success).toBe(true);
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: initial,
      });
      failActivation.mockRestore();
      const writes = vi.spyOn(syncStorage, 'saveInStorage');
      const results = await Promise.all([
        sync.sync('laureats', true, auditContext),
        sync.sync('laureats', true, auditContext),
      ]);
      expect(results.every((result) => result.success)).toBe(true);
      expect(
        results.map((result) => result.success && result.data.status).sort()
      ).toEqual(['published', 'unchanged']);
      expect(writes).not.toHaveBeenCalled();
      expect(await data.getLaureats()).toEqual(stored);
    });

    test('une publication administrative identique garde son identité et sa date pendant la synchronisation', async () => {
      mockLaureats([sourceLaureat()]);
      const prepared = await admin.plans.plans.electrificationData.prepare(
        laureatsInput()
      );
      await publish('laureats', prepared.data);
      const save = vi.spyOn(syncApp.get(SupabaseService), 'saveInStorage');
      expect(await sync.sync('laureats', true, auditContext)).toMatchObject({
        success: true,
        data: { version: prepared.data.version, status: 'unchanged' },
      });
      expect(save).not.toHaveBeenCalled();
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: prepared.data,
      });
    });

    test('la version suit le contenu validé et les mappings TeT, pas la révision ni les clés JSON', async () => {
      await publish('catalogue', catalogue());
      const read = mockGrist();
      const first = await verifySync('catalogue');
      expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
        success: true,
      });
      const active = await data.getCatalogue();
      if (!active.success) throw new Error(active.error);
      await publishReferences(['test-indicateur']);
      const changed = structuredClone(active.data);
      const next = await verifySync('catalogue');
      expect(next.sourceRevision).toBe(first.sourceRevision);
      expect(next.version).not.toBe(first.version);
      const reordered = Object.fromEntries(Object.entries(changed).reverse());
      await publish('catalogue', {
        ...reordered,
        version: randomUUID(),
      } as ElectrificationConfig);
      expect((await verifySync('catalogue')).version).toBe(next.version);
      read.mockRestore();
      const tables = sourceTables();
      tables.Actions[0].fields.Descriptif = ' Description actualisée '; // trim du DTO validé
      mockGrist(tables, false, 'nouvelle-revision');
      expect(await verifySync('catalogue')).toMatchObject({
        version: next.version,
        sourceRevision: 'nouvelle-revision',
      });
    });

    test('reprend la périodicité publiée dans TeT même si Grist décrit encore un recensement ponctuel', async () => {
      const old = await data.getCatalogue();
      await db.db
        .delete(selectionTable)
        .where(eq(selectionTable.kind, 'catalogue'));
      try {
        const tables = sourceTables();
        tables.Actions[0].fields.Titre =
          'Action lue lors de la première publication';
        const definitions = await publishReferences(['9.1.1-a', '11.1.1-a']);
        tables.Indicateurs = ['9.1.1-a', '11.1.1-a'].map((code, index) => ({
          id: index + 1,
          fields: {
            Code: code,
            Unite: 'nb',
            Frequence: 'Ponctuelle (une fois)',
          },
        }));
        tables.Actions[0].fields.Indicateurs = ['L', 1, 2];
        mockGrist(tables);
        const preview = await verifySync('catalogue');
        expect(preview.published).toBe(false);
        expect(await data.getCatalogue()).toEqual({
          success: false,
          error: 'DATA_UNAVAILABLE',
        });
        expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
          success: true,
          data: { published: true },
        });
        const published = await data.getCatalogue();
        expect(published).toMatchObject({
          success: true,
          data: {
            version: preview.version,
            fiches: {
              actions: [
                expect.objectContaining({
                  code: '1.1.1',
                  champs: expect.objectContaining({
                    titre: 'Action lue lors de la première publication',
                  }),
                }),
              ],
              indicateurs: ['9.1.1-a', '11.1.1-a'].map((code, index) => ({
                code,
                type: 'quantitatif',
                unite: 'nb',
                periodicite: 'annuelle',
                validation: 'validated',
                identifiantReferentiel:
                  definitions[index].identifiantReferentiel,
              })),
            },
          },
        });
        expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
          success: true,
          data: { version: preview.version, status: 'unchanged' },
        });
        expect(await data.getCatalogue()).toEqual(published);
      } finally {
        if (old.success) await publish('catalogue', old.data);
      }
    });

    test('ne dépend pas des métadonnées Grist d’un indicateur sans référence TeT', async () => {
      const tables = sourceTables();
      mockGrist(tables);
      const initial = await verifySync('catalogue');
      tables.Indicateurs[0].fields.Unite = '';
      Reflect.deleteProperty(tables.Indicateurs[0].fields, 'Frequence');

      const next = await verifySync('catalogue');

      expect(next.version).toBe(initial.version);
    });

    test('une correspondance retirée redevient en attente sans modifier le catalogue déjà publié', async () => {
      await publish('catalogue', catalogue());
      await publishReferences(['test-indicateur']);
      mockGrist();
      expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
        success: true,
      });
      const previousCatalogue = await data.getCatalogue();
      await db.db
        .update(indicateurReferenceExterneTable)
        .set({ indicateurId: null })
        .where(
          and(
            eq(
              indicateurReferenceExterneTable.source,
              electrificationGristConfig.catalogue.indicateurReferenceSource
            ),
            eq(indicateurReferenceExterneTable.codeExterne, 'test-indicateur')
          )
        );
      const preview = await admin.plans.plans.electrificationData.prepare({
        kind: 'catalogue',
        version: randomUUID(),
      });
      expect(preview).toMatchObject({
        valid: true,
        data: {
          fiches: {
            indicateurs: [
              {
                code: 'test-indicateur',
                validation: 'pending',
                identifiantReferentiel: null,
                unite: null,
                periodicite: null,
              },
            ],
          },
        },
      });
      expect(await data.getCatalogue()).toEqual(previousCatalogue);
    });

    test('ne réinitialise pas un catalogue dont la version active est introuvable', async () => {
      const initial = catalogue();
      await publish('catalogue', initial);
      await db.db
        .update(selectionTable)
        .set({ version: 'missing-version' })
        .where(eq(selectionTable.kind, 'catalogue'));
      try {
        const read = mockGrist();
        expect(await sync.sync('catalogue', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_DATA',
        });
        expect(
          read.mock.calls.filter(([url]) =>
            String(url).includes('grist.numerique.gouv.fr')
          )
        ).toHaveLength(0);
      } finally {
        await publish('catalogue', initial);
      }
    });

    test('le workflow synchronise le catalogue sans remplacer les lauréats ni les versions précédentes', async () => {
      const previousCatalogue = catalogue();
      const previousLaureats = laureats();
      await publish('catalogue', previousCatalogue);
      await publish('laureats', previousLaureats);
      mockGrist();
      const preview = await verifySync('catalogue');
      expect(await sync.sync('catalogue', true, auditContext)).toMatchObject({
        success: true,
        data: { count: 1, published: true },
      });
      expect(await data.getCatalogue(preview.version)).toMatchObject({
        success: true,
        data: {
          version: preview.version,
          fiches: { actions: [expect.objectContaining({ code: '1.1.1' })] },
        },
      });
      expect(await data.getCatalogue(previousCatalogue.version)).toEqual({
        success: true,
        data: previousCatalogue,
      });
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: previousLaureats,
      });
    });

    test.each([
      { label: 'vide', rows: [] },
      { label: 'colonnes absentes', rows: [{ Nom: 'Territoire' }] },
      {
        label: 'identifiant absent',
        rows: [{ 'Code territoire': 'test', 'Nature du périmètre': 'EPCI' }],
      },
      {
        label: 'nature inconnue',
        rows: [
          {
            'Code territoire': 'test',
            'Identifiant public': '123',
            'Nature du périmètre': 'Inconnue',
          },
        ],
      },
      {
        label: 'identifiant numérique',
        rows: [
          {
            'Code territoire': 'test',
            'Identifiant public': 123,
            'Nature du périmètre': 'EPCI',
          },
        ],
      },
      {
        label: 'groupement sans porteur',
        rows: [
          {
            'Code territoire': 'test',
            'Identifiant public': '',
            'Nature du périmètre': 'Groupement de collectivités',
          },
        ],
      },
    ])(
      'refuse une source $label sans toucher à la version active',
      async ({ rows }) => {
        const initial = laureats();
        await publish('laureats', initial);
        mockLaureats(rows);
        expect(await sync.sync('laureats', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_SOURCE',
        });
        expect(await data.getLaureats()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test.each([
      { options: { changed: true }, error: 'SOURCE_CHANGED' },
      { options: { status: 403 }, error: 'SOURCE_UNAVAILABLE' },
      { options: { status: 302 }, error: 'SOURCE_UNAVAILABLE' },
    ])(
      'ne publie pas si la lecture échoue ($error)',
      async ({ options, error }) => {
        const initial = laureats();
        await publish('laureats', initial);
        mockLaureats([sourceLaureat()], options);
        expect(await sync.sync('laureats', true, auditContext)).toEqual({
          success: false,
          error,
        });
        expect(await data.getLaureats()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test('refuse les codes et collectivités dupliqués, exclut les identifiants inconnus', async () => {
      const initial = laureats();
      await publish('laureats', initial);
      const rows = [sourceLaureat(), sourceLaureat()];
      mockLaureats(rows);
      expect(await sync.sync('laureats', true, auditContext)).toEqual({
        success: false,
        error: 'INVALID_SOURCE',
      });
      rows[1]['Code territoire'] = 'autre';
      rows[1]['Identifiant public'] = 'inconnu';
      expect(await sync.sync('laureats', false, auditContext)).toMatchObject({
        success: true,
        data: { count: 1, excluded: 1, published: false },
      });
      rows[1]['Identifiant public'] = siren;
      expect(await sync.sync('laureats', true, auditContext)).toEqual({
        success: false,
        error: 'INVALID_DATA',
      });
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: initial,
      });
    });

    test('résout les communes par code INSEE et les EPCI par SIREN, sans reprendre les anciens porteurs', async () => {
      const commune = await addTestCollectiviteAndUser(db, {
        user: {},
        collectivite: { type: 'commune', communeCode: 'ZZ001' },
      });
      onTestFinished(commune.cleanup);
      const initial = laureats();
      initial.laureats = [
        { reference: 'groupement-sans-porteur', collectiviteId },
      ];
      await publish('laureats', initial);
      mockLaureats([
        sourceLaureat(),
        {
          'Code territoire': 'commune-source',
          'Identifiant public': 'ZZ001',
          'Nature du périmètre': 'Commune',
        },
        {
          'Code territoire': 'groupement-sans-porteur',
          'Identifiant public': null,
          'Nature du périmètre': 'Groupement de collectivités',
        },
        {
          ...sourceLaureat(),
          'Code territoire': 'type-incohérent',
          'Nature du périmètre': 'Commune',
        },
        {
          ...sourceLaureat(),
          'Code territoire': 'sans-identifiant',
          'Identifiant public': '',
        },
      ]);
      const prepared = await admin.plans.plans.electrificationData.prepare(
        laureatsInput()
      );
      expect(prepared).toMatchObject({
        valid: true,
        excluded: 3,
        data: {
          laureats: [
            {
              reference: 'commune-source',
              collectiviteId: commune.collectivite.id,
            },
            { reference: 'reference-stable', collectiviteId },
          ],
        },
      });
      await publish('laureats', prepared.data);
      expect(await data.getLaureats()).toEqual({
        success: true,
        data: prepared.data,
      });
    });

    test.each([
      { label: 'absente', columns: laureatColumns.slice(1) },
      {
        label: 'ambiguë',
        columns: [
          ...laureatColumns,
          { id: 'autre_code', fields: { label: 'Code territoire' } },
        ],
      },
    ])(
      'refuse une colonne source $label sans modifier la publication',
      async ({ columns }) => {
        const initial = laureats();
        await publish('laureats', initial);
        mockLaureats([sourceLaureat()], { columns });
        expect(await sync.sync('laureats', true, auditContext)).toEqual({
          success: false,
          error: 'INVALID_SOURCE',
        });
        expect(await data.getLaureats()).toEqual({
          success: true,
          data: initial,
        });
      }
    );

    test('authentifie la lecture privée sans suivre de redirection', async () => {
      const config = syncApp.get(ConfigurationService);
      const get = ConfigurationService.prototype.get.bind(config);
      vi.spyOn(config, 'get').mockImplementation((key) =>
        key === 'GRIST_API_KEY'
          ? 'synthetic-grist-token'
          : key === 'ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID'
          ? laureatsDocumentId
          : get(key)
      );
      const read = mockLaureats([sourceLaureat()]);
      expect(await sync.sync('laureats', false, auditContext)).toMatchObject({
        success: true,
      });
      const sourceCalls = read.mock.calls.filter(([url]) =>
        String(url).includes('grist.numerique.gouv.fr')
      );
      expect(sourceCalls).toHaveLength(4);
      for (const [, options] of sourceCalls)
        expect(options).toMatchObject({
          redirect: 'error',
          headers: { Authorization: 'Bearer synthetic-grist-token' },
        });
    });
  });
});
