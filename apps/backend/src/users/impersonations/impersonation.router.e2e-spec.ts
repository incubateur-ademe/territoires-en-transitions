import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
  restrictToApiKeyPermissions,
  signTestAuthToken,
} from '@tet/backend/test';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import {
  AuthenticatedUser,
  AuthUser,
} from '@tet/backend/users/models/auth.models';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import {
  CollectiviteRole,
  Dcp,
  IMPERSONATION_SESSION_HEADER,
  IMPERSONATION_STATE_CHANGED_ERROR,
} from '@tet/domain/users';
import { TRPCError } from '@trpc/server';
import type { CreateExpressContextOptions } from '@trpc/server/adapters/express';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { impersonationSessionTable } from './impersonation-session.table';
import { ResolveImpersonationService } from './resolve-impersonation.service';

const REASON = 'Ticket Crisp 1234 : tableau de bord vide';

const preferences = {
  utils: {
    notifications: {
      isNotifyPiloteActionEnabled: false,
      isNotifyPiloteSousActionEnabled: false,
    },
  },
};

describe('Se connecter en tant que', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let databaseService: DatabaseService;
  let resolveService: ResolveImpersonationService;
  let jwtSecret: string;

  let admin: AuthenticatedUser;
  let target: Dcp;
  let targetUser: AuthenticatedUser;
  let otherTarget: Dcp;
  let supportTarget: Dcp;

  const cleanups: (() => Promise<void>)[] = [];

  /** Utilisateur d'une session GoTrue : son jeton porte un `session_id`. */
  const withSession = (user: Dcp): AuthenticatedUser => {
    const authUser = getAuthUserFromUserCredentials(user);
    return {
      ...authUser,
      jwtPayload: { ...authUser.jwtPayload, session_id: randomUUID() },
    };
  };

  // Une IP par appelant : le compteur de `rateLimit` ne déborde pas d'un test
  // à l'autre.
  const callerFor = (user: AuthUser) =>
    router.createCaller({ user, clientIp: randomUUID() });

  const start = (user: AuthUser, email: string, reason = REASON) => {
    onTestFinished(async () => {
      await databaseService.db
        .update(impersonationSessionTable)
        .set({ endedAt: sql`now()` })
        .where(eq(impersonationSessionTable.adminUserId, admin.id));
    });
    return callerFor(user).users.impersonations.start({ email, reason });
  };

  /**
   * Requête du navigateur : `createContext` lit le jeton de `user` et, s'il est
   * donné, l'en-tête de la session « en tant que » que la page affiche.
   */
  const browserCallerFor = async (
    user: AuthenticatedUser,
    displayedSessionId?: string
  ) =>
    router.createCaller(
      await app.get(TrpcService).createContext({
        req: {
          headers: {
            authorization: `Bearer ${signTestAuthToken(
              { ...user.jwtPayload, sub: user.id },
              jwtSecret
            )}`,
            'x-forwarded-for': randomUUID(),
            ...(displayedSessionId !== undefined && {
              [IMPERSONATION_SESSION_HEADER]: displayedSessionId,
            }),
          },
        },
      } as unknown as CreateExpressContextOptions)
    );

  const expectErrorKey = async (promise: Promise<unknown>, key: string) => {
    const error = await promise.then(
      () => null,
      (e: unknown) => e
    );
    expect(error).toBeInstanceOf(TRPCError);
    expect((error as TRPCError).cause?.message).toBe(key);
    return error as TRPCError;
  };

  const expectPageOutdated = async (promise: Promise<unknown>) => {
    const error = await expectErrorKey(
      promise,
      IMPERSONATION_STATE_CHANGED_ERROR
    );
    expect(error.code).toBe('CONFLICT');
  };

  const activeSessionId = async (user: AuthenticatedUser) => {
    const sessionId = (await resolveService.resolve(user)).impersonation
      ?.sessionId;
    expect(sessionId).toBeDefined();
    return sessionId ?? '';
  };

  const addSuperAdmin = async () => {
    const { user, cleanup } = await addTestUser(databaseService);
    cleanups.push(cleanup);
    await addUserRoleSupport({
      databaseService,
      userId: user.id,
      isSuperAdminRoleEnabled: true,
    });
    return withSession(user);
  };

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);
    resolveService = app.get(ResolveImpersonationService);
    jwtSecret = app.get(ConfigurationService).get('SUPABASE_JWT_SECRET');

    admin = await addSuperAdmin();

    const targetFixture = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    cleanups.push(targetFixture.cleanup);
    target = targetFixture.user;
    targetUser = withSession(target);

    const otherFixture = await addTestUser(databaseService);
    cleanups.push(otherFixture.cleanup);
    otherTarget = otherFixture.user;

    const supportFixture = await addTestUser(databaseService);
    cleanups.push(supportFixture.cleanup);
    supportTarget = supportFixture.user;
    await addUserRoleSupport({ databaseService, userId: supportTarget.id });

    return async () => {
      await databaseService.db
        .delete(impersonationSessionTable)
        .where(eq(impersonationSessionTable.adminUserId, admin.id));
      for (const cleanup of cleanups) {
        await cleanup();
      }
      await app.close();
    };
  });

  describe('Démarrage refusé', () => {
    test("à un utilisateur qui n'est pas support", async () => {
      await expectErrorKey(
        start(targetUser, otherTarget.email),
        'UNAUTHORIZED'
      );
    });

    test('à un support sans le mode super-admin', async () => {
      const { user, cleanup } = await addTestUser(databaseService);
      onTestFinished(cleanup);
      await addUserRoleSupport({ databaseService, userId: user.id });

      await expectErrorKey(
        start(withSession(user), target.email),
        'UNAUTHORIZED'
      );
    });

    test("à une clé d'API, même avec toutes les opérations", async () => {
      await expectErrorKey(
        start(
          restrictToApiKeyPermissions(admin, ['users.impersonations.start']),
          target.email
        ),
        'UNAUTHORIZED'
      );
    });

    test('sans session de connexion GoTrue', async () => {
      await expectErrorKey(
        start(
          {
            ...admin,
            jwtPayload: { ...admin.jwtPayload, session_id: undefined },
          },
          target.email
        ),
        'IMPERSONATION_SESSION_ID_MISSING'
      );
    });

    test('sur soi-même, un compte support ou une adresse inconnue', async () => {
      await expectErrorKey(
        start(admin, admin.jwtPayload.email ?? ''),
        'IMPERSONATION_TARGET_IS_SELF'
      );
      await expectErrorKey(
        start(admin, supportTarget.email),
        'IMPERSONATION_TARGET_IS_SUPPORT'
      );
      await expectErrorKey(
        start(admin, `inconnu-${randomUUID()}@example.com`),
        'IMPERSONATION_TARGET_NOT_FOUND'
      );
    });

    test('sans motif suffisant', async () => {
      await expect(
        start(admin, target.email, '  court  ')
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });

    test("et rien n'est alors usurpé", async () => {
      expect(await resolveService.resolve(admin)).toBe(admin);
    });
  });

  test("la session donne l'identité de la cible, en lecture seule, jusqu'à sa fermeture", async () => {
    const { expiresAt } = await start(admin, target.email.toUpperCase());
    expect((Date.parse(expiresAt) - Date.now()) / 60_000).toBeCloseTo(30, 0);

    const effective = await resolveService.resolve(admin);
    expect(effective).toMatchObject({
      id: target.id,
      jwtPayload: { sub: target.id, email: target.email },
      impersonation: { impersonatorId: admin.id, expiresAt },
    });
    expect(effective.jwtPayload).not.toHaveProperty('session_id');

    const caller = callerFor(effective);
    await expect(caller.users.users.get()).resolves.toMatchObject({
      id: target.id,
      email: target.email,
      impersonation: { impersonatorId: admin.id, expiresAt },
    });

    // La même écriture passe pour la cible elle-même : seule l'usurpation la
    // refuse.
    await expect(
      callerFor(targetUser).users.preferences.update(preferences)
    ).resolves.toBeDefined();
    await expectErrorKey(
      caller.users.preferences.update(preferences),
      'IMPERSONATION_READ_ONLY'
    );

    await caller.users.impersonations.stop();
    expect(await resolveService.resolve(admin)).toBe(admin);

    // Idempotent : sans session en cours, rien à fermer.
    await expect(
      callerFor(admin).users.impersonations.stop()
    ).resolves.toBeUndefined();
  });

  test("les requêtes tRPC du navigateur portent la cible, l'API REST jamais", async () => {
    await start(admin, target.email);
    const token = signTestAuthToken(
      { ...admin.jwtPayload, sub: admin.id },
      jwtSecret
    );

    const { user } = await app.get(TrpcService).createContext({
      req: { headers: { authorization: `Bearer ${token}` } },
    } as unknown as CreateExpressContextOptions);
    expect(user).toMatchObject({
      id: target.id,
      impersonation: { impersonatorId: admin.id },
    });

    const response = await request(app.getHttpServer())
      .get('/utilisateur')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toMatchObject({ id: admin.id });
  });

  test('une session expirée est ignorée', async () => {
    await databaseService.db.insert(impersonationSessionTable).values({
      adminUserId: admin.id,
      targetUserId: target.id,
      adminSessionId: admin.jwtPayload.session_id ?? '',
      reason: REASON,
      startedAt: sql`now() - interval '1 hour'`,
      expiresAt: sql`now() - interval '1 minute'`,
    });

    expect(await resolveService.resolve(admin)).toBe(admin);
  });

  test("ne vaut que pour la session de connexion de l'admin qui l'a ouverte", async () => {
    await start(admin, target.email);

    const otherSession = {
      ...admin,
      jwtPayload: { ...admin.jwtPayload, session_id: randomUUID() },
    };
    expect(await resolveService.resolve(otherSession)).toBe(otherSession);
    expect(
      await resolveService.resolve(
        restrictToApiKeyPermissions(admin, ['plans.fiches.read'])
      )
    ).toMatchObject({ id: admin.id });
  });

  test("s'arrête dès que l'admin quitte le mode super-admin", async () => {
    await start(admin, target.email);
    expect(await resolveService.resolve(admin)).toMatchObject({
      id: target.id,
    });

    await callerFor(admin).users.authorizations.toggleSuperAdminRole({
      isEnabled: false,
    });
    onTestFinished(async () => {
      await addUserRoleSupport({
        databaseService,
        userId: admin.id,
        isSuperAdminRoleEnabled: true,
      });
    });

    expect(await resolveService.resolve(admin)).toBe(admin);
  });

  test('s’arrête dès que le compte cible est supprimé', async () => {
    await start(admin, target.email);

    await databaseService.db
      .update(dcpTable)
      .set({ deleted: true })
      .where(eq(dcpTable.id, target.id));
    onTestFinished(async () => {
      await databaseService.db
        .update(dcpTable)
        .set({ deleted: false })
        .where(eq(dcpTable.id, target.id));
    });

    expect(await resolveService.resolve(admin)).toBe(admin);
  });

  test('une nouvelle session ferme la précédente', async () => {
    await start(admin, target.email);
    await start(admin, otherTarget.email);

    expect(await resolveService.resolve(admin)).toMatchObject({
      id: otherTarget.id,
    });
    const openSessions = await databaseService.db
      .select({ targetUserId: impersonationSessionTable.targetUserId })
      .from(impersonationSessionTable)
      .where(
        sql`${impersonationSessionTable.adminUserId} = ${admin.id} and ${impersonationSessionTable.endedAt} is null`
      );
    expect(openSessions).toEqual([{ targetUserId: otherTarget.id }]);
  });

  test("chaque session de connexion de l'admin a sa propre session « en tant que »", async () => {
    const otherLogin = {
      ...admin,
      jwtPayload: { ...admin.jwtPayload, session_id: randomUUID() },
    };
    await start(admin, target.email);
    await start(otherLogin, otherTarget.email);

    expect(await resolveService.resolve(admin)).toMatchObject({
      id: target.id,
    });
    expect(await resolveService.resolve(otherLogin)).toMatchObject({
      id: otherTarget.id,
    });

    await callerFor(admin).users.impersonations.stop();
    expect(await resolveService.resolve(admin)).toBe(admin);
    expect(await resolveService.resolve(otherLogin)).toMatchObject({
      id: otherTarget.id,
    });
  });

  test("quitter ferme la session même quand sa lecture n'a rien donné", async () => {
    await start(admin, target.email);

    // `createCaller` avec l'admin tel quel : comme si le résolveur avait
    // échoué, aucune usurpation n'est résolue.
    await expect(
      callerFor(admin).users.impersonations.stop()
    ).resolves.toBeUndefined();

    expect(await resolveService.resolve(admin)).toBe(admin);
  });

  describe("Page qui n'affiche plus l'identité effective", () => {
    test('la page qui affiche la session en cours passe, comme une requête sans en-tête', async () => {
      await start(admin, target.email);
      const sessionId = await activeSessionId(admin);

      for (const caller of [
        await browserCallerFor(admin, sessionId),
        await browserCallerFor(admin),
      ]) {
        await expect(caller.users.users.get()).resolves.toMatchObject({
          id: target.id,
        });
        await expectErrorKey(
          caller.users.preferences.update(preferences),
          'IMPERSONATION_READ_ONLY'
        );
      }
    });

    test("une page de l'admin est refusée dès qu'une session commence, lecture comprise", async () => {
      await start(admin, target.email);
      const caller = await browserCallerFor(admin, 'none');

      await expectPageOutdated(caller.users.users.get());
      await expectPageOutdated(caller.users.preferences.update(preferences));
    });

    test('une page de la cible est refusée une fois sa session finie, sans rien exécuter', async () => {
      await start(admin, target.email);
      const endedSessionId = await activeSessionId(admin);
      await callerFor(
        await resolveService.resolve(admin)
      ).users.impersonations.stop();

      const caller = await browserCallerFor(admin, endedSessionId);
      await expectPageOutdated(caller.users.users.get());
      await expectPageOutdated(
        caller.users.impersonations.start({
          email: otherTarget.email,
          reason: REASON,
        })
      );
      expect(await resolveService.resolve(admin)).toBe(admin);
    });

    test('une page de la cible est refusée une fois sa session expirée', async () => {
      const [expired] = await databaseService.db
        .insert(impersonationSessionTable)
        .values({
          adminUserId: admin.id,
          targetUserId: target.id,
          adminSessionId: admin.jwtPayload.session_id ?? '',
          reason: REASON,
          startedAt: sql`now() - interval '1 hour'`,
          expiresAt: sql`now() - interval '1 minute'`,
        })
        .returning({ id: impersonationSessionTable.id });
      onTestFinished(async () => {
        await databaseService.db
          .update(impersonationSessionTable)
          .set({ endedAt: sql`now()` })
          .where(eq(impersonationSessionTable.id, expired.id));
      });

      await expectPageOutdated(
        (await browserCallerFor(admin, expired.id)).users.users.get()
      );
    });

    test('un en-tête mal formé ne correspond à aucune session', async () => {
      for (const header of ['pas-une-session', 'NONE', '']) {
        await expectPageOutdated(
          (await browserCallerFor(admin, header)).users.users.get()
        );
      }
    });

    test('une page périmée peut toujours quitter la session', async () => {
      await start(admin, target.email);
      const sessionId = await activeSessionId(admin);

      await expect(
        (await browserCallerFor(admin, 'none')).users.impersonations.stop()
      ).resolves.toBeUndefined();
      expect(await resolveService.resolve(admin)).toBe(admin);

      await expect(
        (await browserCallerFor(admin, sessionId)).users.impersonations.stop()
      ).resolves.toBeUndefined();
    });
  });
});
