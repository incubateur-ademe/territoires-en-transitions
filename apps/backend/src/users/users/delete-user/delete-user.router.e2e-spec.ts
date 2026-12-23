import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUsers } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { userDeletionLogTable } from '@tet/backend/users/models/user-deletion-log.table';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole, Dcp } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';

describe('users.users.delete', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let collectiviteId: number;
  let collectiviteAdmin: Dcp;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const fixture = await addTestCollectiviteAndUsers(db, {
      users: [{ role: CollectiviteRole.ADMIN }],
    });
    collectiviteId = fixture.collectivite.id;
    [collectiviteAdmin] = fixture.users;

    return async () => {
      await fixture.cleanup();
    };
  });

  beforeEach(() => {
    vi.spyOn(app.get(TrackingService), 'isFeatureEnabled').mockResolvedValue(
      true
    );
  });

  afterEach(() => vi.restoreAllMocks());

  async function addUserToDelete(): Promise<Dcp> {
    const { user, cleanup } = await addTestUser(db, {
      collectiviteId,
      role: CollectiviteRole.EDITION,
    });
    onTestFinished(async () => {
      await db.db
        .delete(userDeletionLogTable)
        .where(eq(userDeletionLogTable.userId, user.id));
      await cleanup();
    });
    return user;
  }

  async function addSupportAgent(): Promise<Dcp> {
    const { user, cleanup } = await addTestUser(db);
    onTestFinished(cleanup);
    const { cleanup: cleanupSupportRole } = await addUserRoleSupport({
      databaseService: db,
      userId: user.id,
    });
    onTestFinished(cleanupSupportRole);
    return user;
  }

  async function isUserDeleted(userId: string): Promise<boolean> {
    const [dcp] = await db.db
      .select({ deleted: dcpTable.deleted })
      .from(dcpTable)
      .where(eq(dcpTable.id, userId));
    return dcp.deleted;
  }

  test('refuse la suppression à un utilisateur standard', async () => {
    const target = await addUserToDelete();
    const { user, cleanup } = await addTestUser(db);
    onTestFinished(cleanup);
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });

    await expect(
      caller.users.users.delete({ userId: target.id })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await isUserDeleted(target.id)).toBe(false);
  });

  test("refuse la suppression à l'admin de la collectivité du compte", async () => {
    const target = await addUserToDelete();
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(collectiviteAdmin),
    });

    await expect(
      caller.users.users.delete({ userId: target.id })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await isUserDeleted(target.id)).toBe(false);
  });

  test("supprime le compte pour le support et l'inscrit au journal", async () => {
    const target = await addUserToDelete();
    const supportAgent = await addSupportAgent();
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(supportAgent),
    });

    const output = await caller.users.users.delete({ userId: target.id });

    const log = await db.db
      .select({
        origin: userDeletionLogTable.origin,
        requestedBy: userDeletionLogTable.requestedBy,
      })
      .from(userDeletionLogTable)
      .where(eq(userDeletionLogTable.userId, target.id));
    expect({
      status: output.status,
      deleted: await isUserDeleted(target.id),
      log,
    }).toEqual({
      status: 'erased',
      deleted: true,
      log: [{ origin: 'support', requestedBy: supportAgent.id }],
    });
  });

  test("refuse la suppression d'un compte support", async () => {
    const otherSupportAgent = await addSupportAgent();
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(await addSupportAgent()),
    });

    await expect(
      caller.users.users.delete({ userId: otherSupportAgent.id })
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Un compte support ne peut pas être supprimé par le support',
    });
    expect(await isUserDeleted(otherSupportAgent.id)).toBe(false);
  });

  test("refuse la suppression à la clé d'API du support", async () => {
    const target = await addUserToDelete();
    const supportSession = getAuthUserFromUserCredentials(
      await addSupportAgent()
    );
    const apiKeyCaller = router.createCaller({
      user: {
        ...supportSession,
        jwtPayload: { ...supportSession.jwtPayload, client_id: 'cle-api-test' },
      },
    });

    await expect(
      apiKeyCaller.users.users.delete({ userId: target.id })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await isUserDeleted(target.id)).toBe(false);
  });

  test("un second appel sur un compte déjà supprimé, même avec l'identifiant en majuscules, réussit sans nouvelle ligne au journal", async () => {
    const target = await addUserToDelete();
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(await addSupportAgent()),
    });

    await caller.users.users.delete({ userId: target.id });
    await caller.users.users.delete({ userId: target.id.toUpperCase() });

    expect(
      await db.db.$count(
        userDeletionLogTable,
        eq(userDeletionLogTable.userId, target.id)
      )
    ).toBe(1);
  });

  test("répond NOT_FOUND quand le compte n'existe pas", async () => {
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(await addSupportAgent()),
    });

    await expect(
      caller.users.users.delete({ userId: randomUUID() })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
