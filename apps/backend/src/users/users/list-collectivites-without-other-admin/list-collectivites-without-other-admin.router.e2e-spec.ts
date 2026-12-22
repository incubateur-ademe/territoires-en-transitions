import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUsers } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole, Dcp } from '@tet/domain/users';
import { beforeAll, describe, expect, onTestFinished, test } from 'vitest';

describe('users.users.listCollectivitesWithoutOtherAdmin', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let supportSession: AuthenticatedUser;
  let supportCaller: ReturnType<TrpcRouter['createCaller']>;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const { user: supportAgent, cleanup } = await addTestUser(db);
    supportSession = getAuthUserFromUserCredentials(supportAgent);
    supportCaller = router.createCaller({ user: supportSession });
    const { cleanup: cleanupSupportRole } = await addUserRoleSupport({
      databaseService: db,
      userId: supportAgent.id,
    });

    return async () => {
      await cleanupSupportRole();
      await cleanup();
    };
  });

  async function addCollectiviteWithMembres(roles: CollectiviteRole[]) {
    const fixture = await addTestCollectiviteAndUsers(db, {
      users: roles.map((role) => ({ role })),
    });
    onTestFinished(fixture.cleanup);
    return fixture;
  }

  async function leaveCollectivite(
    membre: Dcp,
    collectiviteId: number
  ): Promise<void> {
    await router
      .createCaller({ user: getAuthUserFromUserCredentials(membre) })
      .collectivites.membres.remove({ collectiviteId, userId: membre.id });
  }

  test("liste la collectivité dont le compte est le seul admin parmi d'autres membres actifs", async () => {
    const { collectivite, users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin] = users;

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).toEqual([{ collectiviteId: collectivite.id, nom: collectivite.nom }]);
  });

  test('ne liste pas la collectivité qui garde un autre admin', async () => {
    const { users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin] = users;

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).toEqual([]);
  });

  test("ne liste pas la collectivité dont le compte est l'unique membre", async () => {
    const { users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
    ]);
    const [admin] = users;

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).toEqual([]);
  });

  test('ne compte pas les membres qui ont quitté la collectivité', async () => {
    const { collectivite, users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin, formerMembre] = users;
    await leaveCollectivite(formerMembre, collectivite.id);

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).toEqual([]);
  });

  test("liste la collectivité dont l'autre admin l'a quittée", async () => {
    const { collectivite, users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin, formerAdmin] = users;
    await leaveCollectivite(formerAdmin, collectivite.id);

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).toEqual([{ collectiviteId: collectivite.id, nom: collectivite.nom }]);
  });

  test('ne liste pas la collectivité que le compte a quittée', async () => {
    const { collectivite, users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [formerAdmin] = users;
    await leaveCollectivite(formerAdmin, collectivite.id);

    expect(
      await supportCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: formerAdmin.id,
      })
    ).toEqual([]);
  });

  test("refuse la liste à la clé d'API du support", async () => {
    const { users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin] = users;
    const apiKeyCaller = router.createCaller({
      user: {
        ...supportSession,
        jwtPayload: { ...supportSession.jwtPayload, client_id: 'cle-api-test' },
      },
    });

    await expect(
      apiKeyCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test("refuse la liste à l'admin de la collectivité", async () => {
    const { users } = await addCollectiviteWithMembres([
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION,
    ]);
    const [admin] = users;
    const adminCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(admin),
    });

    await expect(
      adminCaller.users.users.listCollectivitesWithoutOtherAdmin({
        userId: admin.id,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
