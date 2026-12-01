import { INestApplication } from '@nestjs/common';
import { membreTable } from '@tet/backend/collectivites/membres/membre.table';
import { utilisateurVerifieTable } from '@tet/backend/users/authorizations/roles/utilisateur-verifie.table';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseServiceInterface } from '@tet/backend/utils/database/database-service.interface';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  CollectiviteRole,
  Dcp,
  defaultUserPreferences,
} from '@tet/domain/users';
import assert from 'assert';
import { and, eq, sql } from 'drizzle-orm';
import { utilisateurSupportTable } from '../authorizations/roles/utilisateur-support.table';
import { utilisateurCollectiviteAccessTable } from '../authorizations/utilisateur-collectivite-access.table';

export type TestUserArgs = {
  collectiviteId?: number | null;
  role?: CollectiviteRole;
  prenom?: string;
  nom?: string;
  /** @default true — met à jour `utilisateur_verifie` après création du compte */
  verified?: boolean;
};

const TEST_USER_PASSWORD = 'yolododo';

// ajoute un utilisateur de test
export async function addTestUser(
  { db }: DatabaseServiceInterface,
  {
    collectiviteId,
    role,
    prenom: customPrenom,
    nom: customNom,
    verified = true,
  }: TestUserArgs = {
    collectiviteId: null,
    role: CollectiviteRole.EDITION,
  }
): Promise<{
  cleanup: () => Promise<void>;
  user: Dcp & { password: string };
}> {
  const prenom = customPrenom ?? `Y${randomVowel()}l${randomVowel()}`;
  const nom = customNom ?? `D${randomVowel()}d${randomVowel()}`;

  // génère un uuid et un email unique
  const userId = crypto.randomUUID();
  const email = `${prenom}_${userId.split('-')[0]}@${nom}.fr`.toLowerCase();

  // insère l'utilisateur (le trigger sync_dcp crée la ligne dcp)
  await db
    .insert(authUsersTable)
    .values([
      {
        instanceId: '00000000-0000-0000-0000-000000000000',
        id: userId,
        aud: 'authenticated',
        role: 'authenticated',
        email,
        encryptedPassword:
          '$2a$10$zHta6/ak2n7cONYwYodHJOJ0cmnhyXKUomwX0D4X0j3sQqWfXNs0C',
        emailConfirmedAt: sql`now()`,
        confirmationToken: '',
        recoveryToken: '',
        emailChangeTokenNew: '',
        emailChange: '',
        rawAppMetaData: {
          provider: 'email',
          providers: ['email'],
        },
        rawUserMetaData: { nom, prenom },
        createdAt: sql`now()`,
        updatedAt: sql`now()`,
      },
    ])
    .returning()
    .then(([u]) => u);

  await db
    .update(dcpTable)
    .set({ cguAccepteesLe: sql`now()` })
    .where(eq(dcpTable.id, userId));

  await db
    .update(utilisateurVerifieTable)
    .set({ verifie: verified })
    .where(eq(utilisateurVerifieTable.userId, userId));

  // rattache l'utilisateur à la collectivité
  if (collectiviteId) {
    await db.insert(utilisateurCollectiviteAccessTable).values([
      {
        userId,
        collectiviteId,
        isActive: true,
        role,
      },
    ]);
  }

  const dcpUser = await db
    .select()
    .from(dcpTable)
    .where(eq(dcpTable.id, userId))
    .then(([u]) => u);

  assert(
    dcpUser,
    `sync_dcp trigger failed to create dcp record for user ${userId}. Check database permissions and trigger configuration.`
  );

  // cleanup
  const cleanup = async () => {
    await db.delete(dcpTable).where(eq(dcpTable.id, userId));
    await db
      .delete(utilisateurVerifieTable)
      .where(eq(utilisateurVerifieTable.userId, userId));
    await db
      .delete(utilisateurCollectiviteAccessTable)
      .where(eq(utilisateurCollectiviteAccessTable.userId, userId));
    await db.delete(membreTable).where(eq(membreTable.userId, userId));
    // `notification.send_to` référence `auth.users` : toute notification
    // produite par le test retiendrait son destinataire.
    await db
      .delete(notificationTable)
      .where(eq(notificationTable.sendTo, userId));
    await db.delete(authUsersTable).where(eq(authUsersTable.id, userId));
  };

  return {
    cleanup,
    user: {
      ...dcpUser,
      password: TEST_USER_PASSWORD,
      preferences: defaultUserPreferences,
    },
  };
}

const SYSTEM_ACCOUNT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Compte à identifiant fixe (compte système…) : créé s'il manque, retiré par
 * `cleanup` seulement si la fixture l'a créé, jamais pour le compte système
 * `00000000-0000-0000-0000-000000000001`. Les lignes qui le référencent
 * doivent être nettoyées avant.
 */
export async function addTestUserWithIdIfAbsent(
  { db }: DatabaseServiceInterface,
  { id, email }: { id: string; email: string }
): Promise<{ cleanup: () => Promise<void> }> {
  // le trigger sync_dcp crée la ligne dcp
  const created = await db
    .insert(authUsersTable)
    .values({
      instanceId: '00000000-0000-0000-0000-000000000000',
      id,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      encryptedPassword: '',
      confirmationToken: '',
      recoveryToken: '',
      emailChangeTokenNew: '',
      emailChange: '',
      rawAppMetaData: { provider: 'email', providers: ['email'] },
      rawUserMetaData: { nom: 'Système', prenom: 'Compte' },
      createdAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .onConflictDoNothing({ target: authUsersTable.id })
    .returning({ id: authUsersTable.id });

  const cleanup = async () => {
    // Plusieurs specs partagent ce compte et peuvent tourner en parallèle.
    if (created.length === 0 || id === SYSTEM_ACCOUNT_ID) return;
    await db.delete(dcpTable).where(eq(dcpTable.id, id));
    await db
      .delete(utilisateurVerifieTable)
      .where(eq(utilisateurVerifieTable.userId, id));
    await db.delete(authUsersTable).where(eq(authUsersTable.id, id));
  };

  return { cleanup };
}

const VOWELS = ['a', 'e', 'i', 'o', 'u', 'y'];
function randomVowel() {
  return VOWELS[Math.floor(Math.random() * (VOWELS.length - 1))];
}

export async function addUserRoleSupport({
  databaseService,
  userId,
  isSupport = true,
  isSuperAdminRoleEnabled = false,
  hasRoleTeteAdmin = false,
  hasRoleTeteAuditeur = false,
}: {
  databaseService: DatabaseServiceInterface;
  userId: string;
  isSupport?: boolean;
  isSuperAdminRoleEnabled?: boolean;
  hasRoleTeteAdmin?: boolean;
  hasRoleTeteAuditeur?: boolean;
}) {
  await databaseService.db
    .update(utilisateurSupportTable)
    .set({
      isSupport: isSupport || false,
      isSuperAdminRoleEnabled: isSuperAdminRoleEnabled || false,
      hasRoleTeteAdmin,
      hasRoleTeteAuditeur,
    })
    .where(eq(utilisateurSupportTable.userId, userId));

  const cleanup = async () => {
    await databaseService.db
      .update(utilisateurSupportTable)
      .set({
        isSupport: false,
        isSuperAdminRoleEnabled: false,
        hasRoleTeteAdmin: false,
        hasRoleTeteAuditeur: false,
      })
      .where(eq(utilisateurSupportTable.userId, userId));
  };

  return {
    cleanup,
  };
}

export async function enableUserSuperAdminMode({
  caller,
}: {
  caller: ReturnType<TrpcRouter['createCaller']>;
}) {
  await caller.users.authorizations.toggleSuperAdminRole({
    isEnabled: true,
  });

  const cleanup = async () => {
    await caller.users.authorizations.toggleSuperAdminRole({
      isEnabled: false,
    });
  };

  return {
    cleanup,
  };
}

export async function addAndEnableUserSuperAdminMode({
  app,
  caller,
  userId,
}: {
  app: INestApplication;
  caller: ReturnType<TrpcRouter['createCaller']>;
  userId: string;
}) {
  const databaseService = app.get(DatabaseService);
  const { cleanup: cleanupAddUserRoleSupport } = await addUserRoleSupport({
    databaseService,
    userId,
  });
  const { cleanup: cleanupEnableUserSuperAdminMode } =
    await enableUserSuperAdminMode({ caller });

  const cleanup = async () => {
    await cleanupEnableUserSuperAdminMode();
    await cleanupAddUserRoleSupport();
  };

  return {
    cleanup,
  };
}

export async function setUserCollectiviteRole(
  { db }: DatabaseServiceInterface,
  {
    userId,
    collectiviteId,
    role,
  }: {
    userId: string;
    collectiviteId: number;
    role: CollectiviteRole;
  }
) {
  await db
    .insert(utilisateurCollectiviteAccessTable)
    .values([
      {
        userId,
        collectiviteId,
        role,
        isActive: true,
      },
    ])
    .onConflictDoUpdate({
      target: [
        utilisateurCollectiviteAccessTable.userId,
        utilisateurCollectiviteAccessTable.collectiviteId,
      ],
      set: {
        role: role,
        isActive: true,
      },
    });

  console.log(`User ${userId} collectivite ${collectiviteId} role ${role} set`);
}

export async function deleteUserCollectiviteRole(
  { db }: DatabaseServiceInterface,
  { userId, collectiviteId }: { userId: string; collectiviteId: number }
) {
  await db
    .delete(utilisateurCollectiviteAccessTable)
    .where(
      and(
        eq(utilisateurCollectiviteAccessTable.userId, userId),
        eq(utilisateurCollectiviteAccessTable.collectiviteId, collectiviteId)
      )
    )
    .returning()
    .then(([u]) => u);
}
