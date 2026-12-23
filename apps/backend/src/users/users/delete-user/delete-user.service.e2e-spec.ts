import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUsers } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { invitationTable } from '@tet/backend/collectivites/membres/invitation.table';
import { membreTable } from '@tet/backend/collectivites/membres/membre.table';
import { createFiche } from '@tet/backend/plans/fiches/fiches.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { userApiKeyTable } from '@tet/backend/users/apikeys/user-api-keys.table';
import { utilisateurSupportTable } from '@tet/backend/users/authorizations/roles/utilisateur-support.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import {
  authAuditLogEntriesTable,
  authIdentitiesTable,
  authSessionsTable,
} from '@tet/backend/users/models/auth-user-records.table';
import { isAuditLogEntryAbout } from '@tet/backend/users/models/auth-audit-log-entry.column';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { userDeletionLogTable } from '@tet/backend/users/models/user-deletion-log.table';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import { CollectiviteRole, Dcp } from '@tet/domain/users';
import { NotificationStatusEnum, NotifiedOnEnum } from '@tet/domain/utils';
import { eq, sql } from 'drizzle-orm';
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
import { DeleteUserErrorEnum } from './delete-user.errors';
import { DeleteUserService } from './delete-user.service';

describe('DeleteUserService', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let deleteUserService: DeleteUserService;
  let collectiviteId: number;
  let admin: Dcp;
  let supportAgent: Dcp;

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);
    deleteUserService = app.get(DeleteUserService);

    const fixture = await addTestCollectiviteAndUsers(db, {
      users: [{ role: CollectiviteRole.ADMIN }, {}],
    });
    collectiviteId = fixture.collectivite.id;
    [admin, supportAgent] = fixture.users;
    await addUserRoleSupport({ databaseService: db, userId: supportAgent.id });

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

  const disableDeletionFlag = (): void => {
    vi.mocked(app.get(TrackingService).isFeatureEnabled).mockResolvedValue(
      false
    );
  };

  const erasureReportOfUserWithCredentialsAndTraces = {
    authUsers: 1,
    authIdentities: 1,
    authRefreshTokens: 0,
    authSessions: 1,
    authOneTimeTokens: 0,
    authMfaFactors: 0,
    authFlowStates: 0,
    authAuditLogEntries: 2,
    dcp: 1,
    collectiviteAccesses: 1,
    membres: 1,
    deletedInvitations: 1,
    anonymizedInvitations: 1,
    apiKeys: 1,
    oidcInvitations: 0,
    oidcIdentities: 0,
    supportRoles: 1,
    verifications: 1,
    deletedNotifications: 1,
    anonymizedNotifications: 1,
    deletionLogs: 1,
  };

  async function addUserToErase(): Promise<Dcp> {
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

  async function addCredentialsAndTraces(user: Dcp): Promise<void> {
    await db.db.insert(authIdentitiesTable).values({
      userId: user.id,
      providerId: user.id,
      provider: 'email',
      identityData: { email: user.email },
    });
    await db.db
      .insert(authSessionsTable)
      .values({ id: randomUUID(), userId: user.id });
    await db.db
      .update(authUsersTable)
      .set({ phone: '0600000000' })
      .where(eq(authUsersTable.id, user.id));
    await db.db
      .update(dcpTable)
      .set({ telephone: '0600000000', limited: true })
      .where(eq(dcpTable.id, user.id));
    await db.db.insert(membreTable).values({
      userId: user.id,
      collectiviteId,
      fonction: 'technique',
      detailsFonction: 'Chargée de mission climat',
      champIntervention: ['cae'],
      estReferent: true,
    });
    await db.db.insert(userApiKeyTable).values({
      clientId: `client-${user.id}`,
      userId: user.id,
      clientSecretHash: 'hash',
      clientSecretTruncated: 'trunc',
    });
    await db.db.insert(invitationTable).values([
      {
        email: user.email.toUpperCase(),
        collectiviteId,
        role: CollectiviteRole.LECTURE,
        createdBy: admin.id,
      },
      {
        email: user.email,
        collectiviteId,
        role: CollectiviteRole.EDITION,
        createdBy: admin.id,
        acceptedAt: sql`now()`,
      },
    ]);
    onTestFinished(async () => {
      await db.db
        .delete(invitationTable)
        .where(eq(invitationTable.collectiviteId, collectiviteId));
    });
    await db.db.insert(authAuditLogEntriesTable).values([
      {
        id: randomUUID(),
        payload: {
          action: 'login',
          actor_id: user.id,
          actor_username: user.email,
        },
      },
      {
        id: randomUUID(),
        payload: {
          action: 'user_modified',
          actor_id: supportAgent.id,
          traits: { user_id: user.id, user_email: user.email },
        },
      },
    ]);
    await addUserRoleSupport({
      databaseService: db,
      userId: user.id,
      isSuperAdminRoleEnabled: true,
      hasRoleTeteAuditeur: true,
    });
    await db.db.insert(notificationTable).values([
      {
        sendTo: user.id,
        status: NotificationStatusEnum.SENT,
        sentToEmail: user.email,
        notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
        notificationData: {},
        createdBy: admin.id,
      },
      {
        sendTo: user.id,
        status: NotificationStatusEnum.PENDING,
        notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
        notificationData: {},
        createdBy: admin.id,
      },
    ]);
  }

  test("efface les données personnelles, les accès et les rôles du compte et l'inscrit au journal", async () => {
    const user = await addUserToErase();
    await addCredentialsAndTraces(user);

    const result = await deleteUserService.deleteUser({
      userId: user.id,
      origin: 'support',
      requestedBy: supportAgent.id,
    });
    expect(result).toEqual({
      success: true,
      data: {
        status: 'erased',
        database: erasureReportOfUserWithCredentialsAndTraces,
      },
    });

    const anonymizedEmail = `supprime-${user.id}@supprime.invalid`;
    const [authUser] = await db.db
      .select({
        email: authUsersTable.email,
        phone: authUsersTable.phone,
        rawUserMetaData: authUsersTable.rawUserMetaData,
        isBanned: sql<boolean>`${authUsersTable.bannedUntil} > now() + interval '99 years'`,
      })
      .from(authUsersTable)
      .where(eq(authUsersTable.id, user.id));
    expect(authUser).toEqual({
      email: anonymizedEmail,
      phone: null,
      rawUserMetaData: {},
      isBanned: true,
    });

    const [dcp] = await db.db
      .select({
        email: dcpTable.email,
        nom: dcpTable.nom,
        prenom: dcpTable.prenom,
        telephone: dcpTable.telephone,
        limited: dcpTable.limited,
        deleted: dcpTable.deleted,
      })
      .from(dcpTable)
      .where(eq(dcpTable.id, user.id));
    expect(dcp).toEqual({
      email: anonymizedEmail,
      nom: 'supprimé',
      prenom: 'Compte',
      telephone: null,
      limited: false,
      deleted: true,
    });

    expect({
      identities: await db.db.$count(
        authIdentitiesTable,
        eq(authIdentitiesTable.userId, user.id)
      ),
      sessions: await db.db.$count(
        authSessionsTable,
        eq(authSessionsTable.userId, user.id)
      ),
      auditLogEntries: await db.db.$count(
        authAuditLogEntriesTable,
        isAuditLogEntryAbout(user.id)
      ),
    }).toEqual({ identities: 0, sessions: 0, auditLogEntries: 0 });

    const access = await db.db
      .select({ isActive: utilisateurCollectiviteAccessTable.isActive })
      .from(utilisateurCollectiviteAccessTable)
      .where(eq(utilisateurCollectiviteAccessTable.userId, user.id));
    expect(access).toEqual([{ isActive: false }]);

    const membres = await db.db
      .select({
        fonction: membreTable.fonction,
        detailsFonction: membreTable.detailsFonction,
        champIntervention: membreTable.champIntervention,
        estReferent: membreTable.estReferent,
      })
      .from(membreTable)
      .where(eq(membreTable.userId, user.id));
    expect(membres).toEqual([
      {
        fonction: null,
        detailsFonction: null,
        champIntervention: null,
        estReferent: false,
      },
    ]);

    const apiKeys = await db.db
      .select()
      .from(userApiKeyTable)
      .where(eq(userApiKeyTable.userId, user.id));
    expect(apiKeys).toEqual([]);

    const invitations = await db.db
      .select({ email: invitationTable.email, role: invitationTable.role })
      .from(invitationTable)
      .where(eq(invitationTable.collectiviteId, collectiviteId));
    expect(invitations).toEqual([
      { email: anonymizedEmail, role: CollectiviteRole.EDITION },
    ]);

    const [roles] = await db.db
      .select({
        isSupport: utilisateurSupportTable.isSupport,
        isSuperAdminRoleEnabled:
          utilisateurSupportTable.isSuperAdminRoleEnabled,
        hasRoleTeteAdmin: utilisateurSupportTable.hasRoleTeteAdmin,
        hasRoleTeteAuditeur: utilisateurSupportTable.hasRoleTeteAuditeur,
      })
      .from(utilisateurSupportTable)
      .where(eq(utilisateurSupportTable.userId, user.id));
    expect(roles).toEqual({
      isSupport: false,
      isSuperAdminRoleEnabled: false,
      hasRoleTeteAdmin: false,
      hasRoleTeteAuditeur: false,
    });

    const notifications = await db.db
      .select({
        status: notificationTable.status,
        sentToEmail: notificationTable.sentToEmail,
      })
      .from(notificationTable)
      .where(eq(notificationTable.sendTo, user.id));
    expect(notifications).toEqual([
      { status: NotificationStatusEnum.SENT, sentToEmail: null },
    ]);

    const log = await db.db
      .select({
        origin: userDeletionLogTable.origin,
        requestedBy: userDeletionLogTable.requestedBy,
      })
      .from(userDeletionLogTable)
      .where(eq(userDeletionLogTable.userId, user.id));
    expect(log).toEqual([{ origin: 'support', requestedBy: supportAgent.id }]);
  });

  test('sans le flag, rend le rapport de la vraie suppression sans rien modifier en base', async () => {
    const user = await addUserToErase();
    await addCredentialsAndTraces(user);
    disableDeletionFlag();

    const dryRun = await deleteUserService.deleteUser({
      userId: user.id,
      origin: 'support',
      requestedBy: supportAgent.id,
    });

    expect(dryRun).toEqual({
      success: true,
      data: {
        status: 'dry-run',
        database: erasureReportOfUserWithCredentialsAndTraces,
      },
    });
    expect(app.get(TrackingService).isFeatureEnabled).toHaveBeenCalledWith(
      'is-delete-user-enabled',
      supportAgent.id,
      undefined,
      { requireExplicitActivation: true }
    );
    const [authUser] = await db.db
      .select({ email: authUsersTable.email })
      .from(authUsersTable)
      .where(eq(authUsersTable.id, user.id));
    expect({
      email: authUser?.email,
      sessions: await db.db.$count(
        authSessionsTable,
        eq(authSessionsTable.userId, user.id)
      ),
      deletionLogs: await db.db.$count(
        userDeletionLogTable,
        eq(userDeletionLogTable.userId, user.id)
      ),
    }).toEqual({ email: user.email, sessions: 1, deletionLogs: 0 });
  });

  test("garde la fiche dont le compte effacé était pilote et l'affiche « Compte supprimé »", async () => {
    const user = await addUserToErase();
    const router = await getTestRouter(app);
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(admin),
    });
    const ficheId = await createFiche({
      caller,
      ficheInput: {
        titre: 'Fiche pilotée par le compte effacé',
        collectiviteId,
        pilotes: [{ userId: user.id }],
      },
    });

    await deleteUserService.deleteUser({ userId: user.id, origin: 'self' });

    const fiche = await caller.plans.fiches.get({ id: ficheId });
    expect(fiche.pilotes).toEqual([
      expect.objectContaining({ userId: user.id, nom: 'Compte supprimé' }),
    ]);
  });

  test("un second effacement réussit sans écrire d'autre ligne au journal", async () => {
    const user = await addUserToErase();

    await deleteUserService.deleteUser({ userId: user.id, origin: 'self' });
    const secondResult = await deleteUserService.deleteUser({
      userId: user.id,
      origin: 'support',
      requestedBy: supportAgent.id,
    });

    expect(secondResult).toEqual({
      success: true,
      data: { status: 'already-erased' },
    });
    const log = await db.db
      .select({
        origin: userDeletionLogTable.origin,
        requestedBy: userDeletionLogTable.requestedBy,
      })
      .from(userDeletionLogTable)
      .where(eq(userDeletionLogTable.userId, user.id));
    expect(log).toEqual([{ origin: 'self', requestedBy: user.id }]);
  });

  test('efface un compte déjà marqué supprimé à la main mais pas anonymisé', async () => {
    const user = await addUserToErase();
    await db.db
      .update(dcpTable)
      .set({ deleted: true })
      .where(eq(dcpTable.id, user.id));

    await deleteUserService.deleteUser({
      userId: user.id,
      origin: 'support',
      requestedBy: supportAgent.id,
    });

    const [authUser] = await db.db
      .select({ email: authUsersTable.email })
      .from(authUsersTable)
      .where(eq(authUsersTable.id, user.id));
    expect(authUser).toEqual({
      email: `supprime-${user.id}@supprime.invalid`,
    });
  });

  test("libère l'ancien email pour un nouveau compte", async () => {
    const user = await addUserToErase();
    await deleteUserService.deleteUser({
      userId: user.id,
      origin: 'inactivity',
    });

    const newUserId = crypto.randomUUID();
    await db.db.insert(authUsersTable).values({
      instanceId: '00000000-0000-0000-0000-000000000000',
      id: newUserId,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
    });
    onTestFinished(async () => {
      await db.db.delete(dcpTable).where(eq(dcpTable.id, newUserId));
      await db.db
        .delete(authUsersTable)
        .where(eq(authUsersTable.id, newUserId));
    });

    const [newDcp] = await db.db
      .select({ email: dcpTable.email, deleted: dcpTable.deleted })
      .from(dcpTable)
      .where(eq(dcpTable.id, newUserId));
    expect(newDcp).toEqual({ email: user.email, deleted: false });
  });

  test("échoue si le compte n'existe pas", async () => {
    const result = await deleteUserService.deleteUser({
      userId: crypto.randomUUID(),
      origin: 'inactivity',
    });

    expect(result).toEqual({
      success: false,
      error: DeleteUserErrorEnum.USER_NOT_FOUND,
    });
  });
});
