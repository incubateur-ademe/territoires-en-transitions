import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { invitationTable } from '@tet/backend/collectivites/membres/invitation.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import {
  addAndEnableUserSuperAdminMode,
  addTestUser,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';

describe('users.users.getUserAccounts', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let supportCaller: ReturnType<TrpcRouter['createCaller']>;
  let supportUserId: string;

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

  test('refuse un utilisateur sans le mode super-admin', async () => {
    const { user } = await addTestUser(db);
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });

    await expect(
      caller.users.users.getUserAccounts({ email: user.email })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test("trouve le compte par l'email du profil comme par celui de connexion, sans tenir compte de la casse", async () => {
    const { user, collectivite } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
    });
    // Avec ProConnect, l'email du profil peut différer de celui de connexion
    const profilEmail = `Profil.${user.email}`;
    await db.db
      .update(dcpTable)
      .set({ email: profilEmail })
      .where(eq(dcpTable.id, user.id));
    await db.db.insert(invitationTable).values({
      email: profilEmail.toLowerCase(),
      collectiviteId: collectivite.id,
      role: CollectiviteRole.LECTURE,
      createdBy: supportUserId,
    });

    for (const email of [user.email.toUpperCase(), profilEmail]) {
      const { accounts } = await supportCaller.users.users.getUserAccounts({
        email,
      });

      expect(accounts).toEqual([
        expect.objectContaining({
          id: user.id,
          email: profilEmail,
          authEmail: user.email,
          isVerified: true,
          isDeactivated: false,
          isDeleted: false,
          collectivites: [
            {
              collectiviteId: collectivite.id,
              nom: collectivite.nom,
              role: CollectiviteRole.EDITION,
              isActive: true,
            },
          ],
          pendingInvitations: [
            expect.objectContaining({
              collectiviteId: collectivite.id,
              role: CollectiviteRole.LECTURE,
            }),
          ],
        }),
      ]);
    }
  });

  test('sans compte, renvoie les invitations en attente pour cet email', async () => {
    const { collectivite } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const email = `invite-${crypto.randomUUID()}@exemple.fr`;
    await db.db.insert(invitationTable).values({
      email,
      collectiviteId: collectivite.id,
      role: CollectiviteRole.ADMIN,
      createdBy: supportUserId,
    });

    const result = await supportCaller.users.users.getUserAccounts({
      email: email.toUpperCase(),
    });

    expect(result).toEqual({
      accounts: [],
      pendingInvitations: [
        expect.objectContaining({
          email,
          collectiviteId: collectivite.id,
          collectiviteNom: collectivite.nom,
          role: CollectiviteRole.ADMIN,
        }),
      ],
    });
  });
});
