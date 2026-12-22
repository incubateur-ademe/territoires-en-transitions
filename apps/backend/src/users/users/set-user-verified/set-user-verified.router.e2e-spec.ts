import { INestApplication } from '@nestjs/common';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import {
  addAndEnableUserSuperAdminMode,
  addTestUser,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';

describe('users.users.setUserVerified', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let supportCaller: ReturnType<TrpcRouter['createCaller']>;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const { user } = await addTestUser(db);
    supportCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });
    await addAndEnableUserSuperAdminMode({
      app,
      caller: supportCaller,
      userId: user.id,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const isVerified = async (email: string) => {
    const { accounts } = await supportCaller.users.users.getUserAccounts({
      email,
    });
    return accounts[0]?.isVerified;
  };

  test('refuse un utilisateur sans le mode super-admin, y compris sur lui-même', async () => {
    const { user } = await addTestUser(db, { verified: false });
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });

    await expect(
      caller.users.users.setUserVerified({ userId: user.id })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await isVerified(user.email)).toBe(false);
  });

  test('vérifie un compte non vérifié', async () => {
    const { user } = await addTestUser(db, { verified: false });

    await supportCaller.users.users.setUserVerified({ userId: user.id });

    expect(await isVerified(user.email)).toBe(true);
  });
});
