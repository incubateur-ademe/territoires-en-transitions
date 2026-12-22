import { Injectable } from '@nestjs/common';
import { invitationTable } from '@tet/backend/collectivites/membres/invitation.table';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { utilisateurVerifieTable } from '@tet/backend/users/authorizations/roles/utilisateur-verifie.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import {
  authUsersTable,
  isBannedSql,
} from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { sqlToDateTimeISO } from '@tet/backend/utils/column.utils';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { CollectiviteRole, ResourceType } from '@tet/domain/users';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';

export const getUserAccountsInputSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ pattern: z.regexes.unicodeEmail })),
});

export type GetUserAccountsInput = z.infer<typeof getUserAccountsInputSchema>;

export type PendingInvitation = {
  id: string;
  email: string;
  collectiviteId: number;
  collectiviteNom: string;
  role: CollectiviteRole;
  createdAt: string;
};

export type UserAccount = {
  id: string;
  /** Email du profil (`dcp`) */
  email: string;
  /** Email de connexion (`auth.users`), distinct du profil avec ProConnect */
  authEmail: string | null;
  nom: string;
  prenom: string;
  createdAt: string;
  isVerified: boolean;
  isDeactivated: boolean;
  isDeleted: boolean;
  collectivites: {
    collectiviteId: number;
    nom: string;
    role: CollectiviteRole;
    isActive: boolean;
  }[];
  pendingInvitations: PendingInvitation[];
};

export type GetUserAccountsOutput = {
  /** Plusieurs comptes quand l'email du profil et celui de connexion divergent */
  accounts: UserAccount[];
  pendingInvitations: PendingInvitation[];
};

const access = utilisateurCollectiviteAccessTable;

@Injectable()
export class GetUserAccountsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService
  ) {}

  async getUserAccounts(
    { email }: GetUserAccountsInput,
    { user }: ServiceSecondArg
  ): Promise<Result<GetUserAccountsOutput, CommonError>> {
    const permission = await this.permissionService.isAllowed(
      user,
      'users.mutate',
      ResourceType.PLATEFORME,
      null
    );
    if (!permission.success) {
      return failure(CommonErrorEnum.UNAUTHORIZED);
    }

    const db = this.databaseService.db;

    const accounts = await db
      .select({
        id: authUsersTable.id,
        email: dcpTable.email,
        authEmail: authUsersTable.email,
        nom: dcpTable.nom,
        prenom: dcpTable.prenom,
        createdAt: sqlToDateTimeISO(authUsersTable.createdAt),
        isVerified: sql<boolean>`coalesce(${utilisateurVerifieTable.verifie}, false)`,
        isDeactivated: sql<boolean>`${dcpTable.limited} or ${isBannedSql}`,
        isDeleted: dcpTable.deleted,
      })
      .from(authUsersTable)
      .innerJoin(dcpTable, eq(dcpTable.id, authUsersTable.id))
      .leftJoin(
        utilisateurVerifieTable,
        eq(utilisateurVerifieTable.userId, authUsersTable.id)
      )
      .where(
        or(
          eq(sql`lower(${dcpTable.email})`, email),
          eq(sql`lower(${authUsersTable.email})`, email)
        )
      )
      .orderBy(asc(authUsersTable.createdAt));

    const accountEmails = (account: (typeof accounts)[number]) =>
      [account.email, account.authEmail]
        .filter((e): e is string => !!e)
        .map((e) => e.toLowerCase());

    const emails = [...new Set([email, ...accounts.flatMap(accountEmails)])];

    const [collectivites, invitations] = await Promise.all([
      accounts.length === 0
        ? []
        : db
            .select({
              userId: access.userId,
              collectiviteId: access.collectiviteId,
              nom: collectiviteTable.nom,
              role: access.role,
              isActive: access.isActive,
            })
            .from(access)
            .innerJoin(
              collectiviteTable,
              eq(collectiviteTable.id, access.collectiviteId)
            )
            .where(
              inArray(
                access.userId,
                accounts.map(({ id }) => id)
              )
            )
            .orderBy(desc(access.isActive), asc(collectiviteTable.nom)),
      db
        .select({
          id: invitationTable.id,
          email: invitationTable.email,
          collectiviteId: invitationTable.collectiviteId,
          collectiviteNom: collectiviteTable.nom,
          role: invitationTable.role,
          createdAt: sqlToDateTimeISO(invitationTable.createdAt),
        })
        .from(invitationTable)
        .innerJoin(
          collectiviteTable,
          eq(collectiviteTable.id, invitationTable.collectiviteId)
        )
        .where(
          and(
            inArray(sql`lower(${invitationTable.email})`, emails),
            eq(invitationTable.pending, true)
          )
        )
        .orderBy(desc(invitationTable.createdAt)),
    ]);

    const invitationsSentTo = (targets: string[]) =>
      invitations.filter((invitation) =>
        targets.includes(invitation.email.toLowerCase())
      );

    return success({
      accounts: accounts.map((account) => ({
        ...account,
        collectivites: collectivites
          .filter(({ userId }) => userId === account.id)
          .map(({ userId: _, ...collectivite }) => collectivite),
        pendingInvitations: invitationsSentTo(accountEmails(account)),
      })),
      pendingInvitations: invitationsSentTo([email]),
    });
  }
}
