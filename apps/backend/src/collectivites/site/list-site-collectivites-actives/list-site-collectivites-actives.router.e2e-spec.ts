import { INestApplication } from '@nestjs/common';
import {
  addTestCollectivite,
  addTestCollectiviteAndUser,
} from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import { CollectiviteRole } from '@tet/domain/users';

const nouveauSiren = () => `9${Math.random().toString().substring(2, 10)}`;

describe('collectivites.site : collectivités actives', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let databaseService: DatabaseService;

  const sirenActive = nouveauSiren();
  const sirenSansMembre = nouveauSiren();
  const sirenDreal = nouveauSiren();
  const sirenRegion = nouveauSiren();

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);

    const active = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.EDITION },
      collectivite: {
        nom: `Active ${sirenActive}`,
        siren: sirenActive,
        natureInsee: 'CA',
        population: 120_000,
      },
    });
    const sansMembre = await addTestCollectivite(databaseService, {
      nom: `Sans membre ${sirenSansMembre}`,
      siren: sirenSansMembre,
      natureInsee: 'CC',
    });
    const dreal = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.EDITION },
      collectivite: {
        nom: `DREAL ${sirenDreal}`,
        siren: sirenDreal,
        type: collectiviteTypeEnum.DREAL,
      },
    });
    const region = await addTestCollectivite(databaseService, {
      nom: `Région ${sirenRegion}`,
      siren: sirenRegion,
      type: collectiviteTypeEnum.REGION,
      regionCode: '84',
    });

    return async () => {
      await active.cleanup();
      await sansMembre.cleanup();
      await dreal.cleanup();
      await region.cleanup();
      await app.close();
    };
  });

  const anonymousCaller = () =>
    router.createCaller({ user: null, clientIp: '198.51.100.40' }).collectivites
      .site;

  test('liste une collectivité qui a un membre actif, avec son type', async () => {
    const actives = await anonymousCaller().listCollectivitesActives();

    expect(actives.find(({ code }) => code === sirenActive)).toMatchObject({
      nom: `Active ${sirenActive}`,
      type: 'CA',
      population: 120_000,
    });
  });

  test('écarte une collectivité sans membre actif et les services de l’État', async () => {
    const codes = (await anonymousCaller().listCollectivitesActives()).map(
      ({ code }) => code
    );

    expect(codes).not.toContain(sirenSansMembre);
    expect(codes).not.toContain(sirenDreal);
  });

  test('renvoie le contour d’une région', async () => {
    const contour = await anonymousCaller().getContourCollectivite({
      code: sirenRegion,
    });

    expect(contour?.type).toMatch(/^(Multi)?Polygon$/);
  });

  test('ne renvoie aucun contour pour un code inconnu', async () => {
    const contour = await anonymousCaller().getContourCollectivite({
      code: nouveauSiren(),
    });

    expect(contour).toBeNull();
  });
});
