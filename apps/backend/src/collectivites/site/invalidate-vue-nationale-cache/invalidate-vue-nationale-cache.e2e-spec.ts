import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  completeTestDossierPcaet,
  publierTestDemarchePcaet,
} from '@tet/backend/demarches/pcaet/demarches-pcaet.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getDisposableTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { BackendConfigurationType } from '@tet/backend/utils/config/configuration.model';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { VUE_NATIONALE_CACHE_PATH } from './invalidate-vue-nationale-cache.service';

const SECRET = 'secret-de-test';

type AppelSite = { method?: string; url?: string; authorization?: string };

describe('Cache de la vue nationale vidé à la publication d’un PCAET', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let site: Server;
  let appelsSite: AppelSite[] = [];
  let statutSite = 204;

  const publierUnPcaet = async () => {
    const fixture = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
    });
    const collectiviteId = fixture.collectivite.id;
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(fixture.user),
    });
    const demarche = await caller.demarches.pcaet.create({ collectiviteId });
    await completeTestDossierPcaet(db, {
      collectiviteId,
      demarcheId: demarche.id,
    });
    await caller.demarches.pcaet.transmettrePourAvis({
      collectiviteId,
      demarcheId: demarche.id,
    });
    appelsSite = [];
    await publierTestDemarchePcaet(app, db, caller, {
      collectiviteId,
      demarcheId: demarche.id,
    });
    return caller.demarches.pcaet.get({
      collectiviteId,
      demarcheId: demarche.id,
    });
  };

  beforeAll(async () => {
    site = createServer((request, response) => {
      appelsSite.push({
        method: request.method,
        url: request.url,
        authorization: request.headers.authorization,
      });
      response.statusCode = statutSite;
      response.end();
    });
    await new Promise<void>((resolve) => site.listen(0, resolve));
    const siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;

    app = await getDisposableTestApp({
      overrides: (builder) =>
        builder.overrideProvider(ConfigurationService).useFactory({
          inject: [ConfigService],
          factory: (
            configService: ConfigService<BackendConfigurationType, true>
          ) => {
            const configuration = new ConfigurationService(configService);
            const get = configuration.get.bind(configuration);
            configuration.get = (key) => {
              if (key === 'SITE_URL') return siteUrl;
              if (key === 'SITE_REVALIDATE_SECRET') return SECRET;
              return get(key);
            };
            return configuration;
          },
        }),
    });
    router = app.get(TrpcRouter);
    db = await getTestDatabase(app);

    return async () => {
      await app.close();
      await new Promise((resolve) => site.close(resolve));
    };
  });

  test('Appeler la route du site avec le secret après la publication', async () => {
    statutSite = 204;

    const publiee = await publierUnPcaet();

    expect(publiee.status).toBe('publie');
    expect(appelsSite).toEqual([
      {
        method: 'POST',
        url: VUE_NATIONALE_CACHE_PATH,
        authorization: `Bearer ${SECRET}`,
      },
    ]);
  });

  test('Publier quand même si le site refuse de vider le cache', async () => {
    statutSite = 500;

    const publiee = await publierUnPcaet();

    expect(publiee.status).toBe('publie');
    expect(appelsSite).toHaveLength(1);
  });
});
