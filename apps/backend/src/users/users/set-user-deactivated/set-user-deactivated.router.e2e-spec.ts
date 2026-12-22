import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
  signTestAuthToken,
} from '@tet/backend/test';
import { ConvertJwtToAuthUserService } from '@tet/backend/users/convert-jwt-to-auth-user.service';
import { AuthRole } from '@tet/backend/users/models/auth.models';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import {
  addAndEnableUserSuperAdminMode,
  addTestUser,
} from '@tet/backend/users/users/users.test-fixture';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import assert from 'assert';
import { eq } from 'drizzle-orm';

describe('users.users.setUserDeactivated', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let supportCaller: ReturnType<TrpcRouter['createCaller']>;
  let supportUserId: string;

  // Le vrai GoTrue : c'est lui qui refuse connexion et rafraîchissement
  const supabase = createClient(
    process.env.SUPABASE_URL as string,
    process.env.SUPABASE_ANON_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const { user } = await addTestUser(db);
    supportUserId = user.id;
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

  const getAccount = async (email: string) => {
    const { accounts } = await supportCaller.users.users.getUserAccounts({
      email,
    });
    return accounts[0];
  };

  const setDeactivated = (userId: string, isDeactivated: boolean) =>
    supportCaller.users.users.setUserDeactivated({ userId, isDeactivated });

  test('refuse un utilisateur sans le mode super-admin', async () => {
    const { user } = await addTestUser(db);
    const { user: other } = await addTestUser(db);
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });

    await expect(
      caller.users.users.setUserDeactivated({
        userId: other.id,
        isDeactivated: true,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await getAccount(other.email)).isDeactivated).toBe(false);
  });

  test('refuse de désactiver son propre compte', async () => {
    await expect(setDeactivated(supportUserId, true)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'CANNOT_DEACTIVATE_SELF',
    });
  });

  test('désactiver retire les droits et coupe connexion, sessions et jetons ; recommencer ne change rien', async () => {
    const { user, collectivite } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const credentials = { email: user.email, password: user.password };
    const { data } = await supabase.auth.signInWithPassword(credentials);
    assert(data.session, 'connexion initiale impossible');
    const apiKeyToken = signTestAuthToken(
      {
        role: AuthRole.AUTHENTICATED,
        sub: user.id,
        client_id: 'cid_test',
      },
      app.get(ConfigurationService).get('SUPABASE_JWT_SECRET')
    );

    await setDeactivated(user.id, true);
    await setDeactivated(user.id, true);

    expect(await getAccount(user.email)).toMatchObject({
      isDeactivated: true,
      collectivites: [{ collectiviteId: collectivite.id, isActive: false }],
    });

    const convertJwt = app.get(ConvertJwtToAuthUserService);
    await expect(
      convertJwt.convertJwtToAuthUser(data.session.access_token)
    ).rejects.toThrow(UnauthorizedException);
    await expect(convertJwt.convertJwtToAuthUser(apiKeyToken)).rejects.toThrow(
      UnauthorizedException
    );

    // La RLS laisse chacun modifier son `dcp` : le bannissement fait foi
    await db.db
      .update(dcpTable)
      .set({ limited: false })
      .where(eq(dcpTable.id, user.id));
    await expect(
      convertJwt.convertJwtToAuthUser(data.session.access_token)
    ).rejects.toThrow(UnauthorizedException);

    // Le proxy de l'app lit la session auprès de GoTrue à chaque navigation
    const sessionUser = await supabase.auth.getUser(data.session.access_token);
    expect(sessionUser.data.user).toBeNull();

    const refresh = await supabase.auth.refreshSession({
      refresh_token: data.session.refresh_token,
    });
    expect(refresh.data.session).toBeNull();

    const login = await supabase.auth.signInWithPassword(credentials);
    expect(login.data.session).toBeNull();
  });

  test('réactiver rend la connexion, pas les droits', async () => {
    const { user, collectivite } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
    });
    await setDeactivated(user.id, true);

    await setDeactivated(user.id, false);
    await setDeactivated(user.id, false);

    expect(await getAccount(user.email)).toMatchObject({
      isDeactivated: false,
      collectivites: [{ collectiviteId: collectivite.id, isActive: false }],
    });
    const login = await supabase.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });
    expect(login.error).toBeNull();
    assert(login.data.session);
    await expect(
      app
        .get(ConvertJwtToAuthUserService)
        .convertJwtToAuthUser(login.data.session.access_token)
    ).resolves.toMatchObject({ id: user.id });
  });
});
