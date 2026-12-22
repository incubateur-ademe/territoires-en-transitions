import { Injectable, Logger } from '@nestjs/common';
import { invitationTable } from '@tet/backend/collectivites/membres/invitation.table';
import { membreTable } from '@tet/backend/collectivites/membres/membre.table';
import { userApiKeyTable } from '@tet/backend/users/apikeys/user-api-keys.table';
import { utilisateurIdentiteOidcInvitationTable } from '@tet/backend/users/authentications/oidc/models/utilisateur-identite-oidc-invitation.table';
import { utilisateurIdentiteOidcTable } from '@tet/backend/users/authentications/oidc/models/utilisateur-identite-oidc.table';
import { utilisateurSupportTable } from '@tet/backend/users/authorizations/roles/utilisateur-support.table';
import { utilisateurVerifieTable } from '@tet/backend/users/authorizations/roles/utilisateur-verifie.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import {
  authAuditLogEntriesTable,
  authFlowStateTable,
  authIdentitiesTable,
  authMfaFactorsTable,
  authOneTimeTokensTable,
  authRefreshTokensTable,
  authSessionsTable,
} from '@tet/backend/users/models/auth-user-records.table';
import { isAuditLogEntryAbout } from '@tet/backend/users/models/auth-audit-log-entry.column';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import {
  UserDeletionOrigin,
  userDeletionLogTable,
} from '@tet/backend/users/models/user-deletion-log.table';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { isErrorWithCause } from '@tet/backend/utils/nest/errors.utils';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { NotificationStatusEnum } from '@tet/domain/utils';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { DeleteUserError, DeleteUserErrorEnum } from './delete-user.errors';
import { DELETED_ACCOUNT_NAME } from './delete-user.rules';

const anonymizedUserProperties = {
  phone: null,
  phoneChange: '',
  phoneChangeToken: '',
  rawUserMetaData: {},
  encryptedPassword: '',
  emailChange: '',
  emailChangeTokenNew: '',
  emailChangeTokenCurrent: '',
  confirmationToken: '',
  recoveryToken: '',
  reauthenticationToken: '',
} as const satisfies Partial<typeof authUsersTable.$inferInsert>;

function describeDatabaseError(error: unknown): string {
  if (!isErrorWithCause(error)) {
    return 'unknown error';
  }
  return `code ${error.cause.code ?? 'unknown'}, constraint ${
    error.cause.constraint ?? 'none'
  }`;
}

type AnonymizeUserInput = {
  userId: string;
  previousEmail: string | null;
  anonymizedEmail: string;
  origin: UserDeletionOrigin;
  requestedBy: string | null;
};

@Injectable()
export class DeleteUserRepository {
  private readonly logger = new Logger(DeleteUserRepository.name);

  async lockUserEmail(
    userId: string,
    tx: Transaction
  ): Promise<Result<string | null, DeleteUserError>> {
    try {
      const [user] = await tx
        .select({ email: authUsersTable.email })
        .from(authUsersTable)
        .where(eq(authUsersTable.id, userId))
        .for('update');

      if (!user) {
        return failure(DeleteUserErrorEnum.USER_NOT_FOUND);
      }
      return success(user.email);
    } catch (error) {
      this.logger.error(
        `Failed to read user ${userId}: ${describeDatabaseError(error)}`
      );
      return failure(DeleteUserErrorEnum.DATABASE_ERROR);
    }
  }

  async anonymizeUser(
    input: AnonymizeUserInput,
    tx: Transaction
  ): Promise<Result<void, DeleteUserError>> {
    try {
      await this.anonymizeAuthUser(input, tx);
      await this.deleteAuthRecords(input.userId, tx);
      await this.anonymizeDcp(input, tx);
      await this.revokeCollectiviteAccess(input.userId, tx);
      await this.clearMembreDetails(input.userId, tx);
      await this.forgetInvitations(input, tx);
      await this.deleteApiKeys(input.userId, tx);
      await this.deleteOidcIdentities(input.userId, tx);
      await this.revokePlatformRoles(input.userId, tx);
      await this.forgetNotifications(input.userId, tx);
      await this.logDeletion(input, tx);
      return success(undefined);
    } catch (error) {
      this.logger.error(
        `Failed to erase user ${input.userId}: ${describeDatabaseError(error)}`
      );
      return failure(DeleteUserErrorEnum.DATABASE_ERROR);
    }
  }

  private async anonymizeAuthUser(
    { userId, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(authUsersTable)
      .set({
        ...anonymizedUserProperties,
        email: anonymizedEmail,
        bannedUntil: sql`now() + interval '100 years'`,
        updatedAt: sql`now()`,
      })
      .where(eq(authUsersTable.id, userId));
  }

  private async deleteAuthRecords(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .delete(authIdentitiesTable)
      .where(eq(authIdentitiesTable.userId, userId));
    await tx
      .delete(authRefreshTokensTable)
      .where(eq(authRefreshTokensTable.userId, userId));
    await tx
      .delete(authSessionsTable)
      .where(eq(authSessionsTable.userId, userId));
    await tx
      .delete(authOneTimeTokensTable)
      .where(eq(authOneTimeTokensTable.userId, userId));
    await tx
      .delete(authMfaFactorsTable)
      .where(eq(authMfaFactorsTable.userId, userId));
    await tx
      .delete(authFlowStateTable)
      .where(eq(authFlowStateTable.userId, userId));
    await tx
      .delete(authAuditLogEntriesTable)
      .where(isAuditLogEntryAbout(userId));
  }

  private async anonymizeDcp(
    { userId, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(dcpTable)
      .set({
        email: anonymizedEmail,
        ...DELETED_ACCOUNT_NAME,
        telephone: null,
        limited: false,
        deleted: true,
      })
      .where(eq(dcpTable.id, userId));
  }

  private async revokeCollectiviteAccess(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(utilisateurCollectiviteAccessTable)
      .set({ isActive: false })
      .where(eq(utilisateurCollectiviteAccessTable.userId, userId));
  }

  private async clearMembreDetails(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(membreTable)
      .set({
        fonction: null,
        detailsFonction: null,
        champIntervention: null,
        estReferent: false,
      })
      .where(eq(membreTable.userId, userId));
  }

  private async forgetInvitations(
    { previousEmail, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<void> {
    if (!previousEmail) {
      return;
    }
    const isAddressedToPreviousEmail = sql`lower(${invitationTable.email}) = lower(${previousEmail})`;
    await tx
      .delete(invitationTable)
      .where(
        and(
          isAddressedToPreviousEmail,
          isNull(invitationTable.acceptedAt),
          eq(invitationTable.active, true)
        )
      );
    await tx
      .update(invitationTable)
      .set({ email: anonymizedEmail })
      .where(isAddressedToPreviousEmail);
  }

  private async deleteApiKeys(userId: string, tx: Transaction): Promise<void> {
    await tx.delete(userApiKeyTable).where(eq(userApiKeyTable.userId, userId));
  }

  private async deleteOidcIdentities(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .delete(utilisateurIdentiteOidcInvitationTable)
      .where(eq(utilisateurIdentiteOidcInvitationTable.userId, userId));
    await tx
      .delete(utilisateurIdentiteOidcTable)
      .where(eq(utilisateurIdentiteOidcTable.userId, userId));
  }

  private async revokePlatformRoles(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(utilisateurSupportTable)
      .set({
        isSupport: false,
        isSuperAdminRoleEnabled: false,
        hasRoleTeteAdmin: false,
        hasRoleTeteAuditeur: false,
      })
      .where(eq(utilisateurSupportTable.userId, userId));
    await tx
      .update(utilisateurVerifieTable)
      .set({ verifie: false })
      .where(eq(utilisateurVerifieTable.userId, userId));
  }

  private async forgetNotifications(
    userId: string,
    tx: Transaction
  ): Promise<void> {
    await tx
      .delete(notificationTable)
      .where(
        and(
          eq(notificationTable.sendTo, userId),
          ne(notificationTable.status, NotificationStatusEnum.SENT)
        )
      );
    await tx
      .update(notificationTable)
      .set({ sentToEmail: null })
      .where(eq(notificationTable.sendTo, userId));
  }

  private async logDeletion(
    { userId, origin, requestedBy }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<void> {
    await tx
      .insert(userDeletionLogTable)
      .values({ userId, origin, requestedBy });
  }
}
