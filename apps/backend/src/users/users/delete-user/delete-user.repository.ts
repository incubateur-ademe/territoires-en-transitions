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
import {
  AuthRecordsReport,
  DeleteUserDatabaseReport,
  InvitationsReport,
  NotificationsReport,
  OidcRecordsReport,
  PlatformRolesReport,
} from './delete-user.output';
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

const describeDatabaseError = (error: unknown): string => {
  if (!isErrorWithCause(error)) {
    return 'unknown error';
  }
  return `code ${error.cause.code ?? 'unknown'}, constraint ${
    error.cause.constraint ?? 'none'
  }`;
};

const toRowCount = ({ rowCount }: { rowCount: number | null }): number =>
  rowCount ?? 0;

class AnonymizationPreviewRollback extends Error {
  constructor(readonly report: DeleteUserDatabaseReport) {
    super('Anonymization preview rolled back');
  }
}

const isAnonymizationPreviewRollback = (
  error: unknown
): error is AnonymizationPreviewRollback =>
  error instanceof AnonymizationPreviewRollback;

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
  ): Promise<Result<DeleteUserDatabaseReport, DeleteUserError>> {
    try {
      return success(await this.eraseUser(input, tx));
    } catch (error) {
      this.logger.error(
        `Failed to erase user ${input.userId}: ${describeDatabaseError(error)}`
      );
      return failure(DeleteUserErrorEnum.DATABASE_ERROR);
    }
  }

  async previewAnonymization(
    input: AnonymizeUserInput,
    tx: Transaction
  ): Promise<Result<DeleteUserDatabaseReport, DeleteUserError>> {
    try {
      return await tx.transaction(async (savepoint): Promise<never> => {
        const report = await this.eraseUser(input, savepoint);
        throw new AnonymizationPreviewRollback(report);
      });
    } catch (error) {
      if (isAnonymizationPreviewRollback(error)) {
        return success(error.report);
      }
      this.logger.error(
        `Failed to preview the erasure of user ${
          input.userId
        }: ${describeDatabaseError(error)}`
      );
      return failure(DeleteUserErrorEnum.DATABASE_ERROR);
    }
  }

  private async eraseUser(
    input: AnonymizeUserInput,
    tx: Transaction
  ): Promise<DeleteUserDatabaseReport> {
    const authUsers = await this.anonymizeAuthUser(input, tx);
    const authRecords = await this.deleteAuthRecords(input.userId, tx);
    const dcp = await this.anonymizeDcp(input, tx);
    const collectiviteAccesses = await this.revokeCollectiviteAccess(
      input.userId,
      tx
    );
    const membres = await this.clearMembreDetails(input.userId, tx);
    const invitations = await this.forgetInvitations(input, tx);
    const apiKeys = await this.deleteApiKeys(input.userId, tx);
    const oidcRecords = await this.deleteOidcIdentities(input.userId, tx);
    const platformRoles = await this.revokePlatformRoles(input.userId, tx);
    const notifications = await this.forgetNotifications(input.userId, tx);
    const deletionLogs = await this.logDeletion(input, tx);
    return {
      authUsers,
      ...authRecords,
      dcp,
      collectiviteAccesses,
      membres,
      ...invitations,
      apiKeys,
      ...oidcRecords,
      ...platformRoles,
      ...notifications,
      deletionLogs,
    };
  }

  private async anonymizeAuthUser(
    { userId, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx
        .update(authUsersTable)
        .set({
          ...anonymizedUserProperties,
          email: anonymizedEmail,
          bannedUntil: sql`now() + interval '100 years'`,
          updatedAt: sql`now()`,
        })
        .where(eq(authUsersTable.id, userId))
    );
  }

  private async deleteAuthRecords(
    userId: string,
    tx: Transaction
  ): Promise<AuthRecordsReport> {
    const authIdentities = toRowCount(
      await tx
        .delete(authIdentitiesTable)
        .where(eq(authIdentitiesTable.userId, userId))
    );
    const authRefreshTokens = toRowCount(
      await tx
        .delete(authRefreshTokensTable)
        .where(eq(authRefreshTokensTable.userId, userId))
    );
    const authSessions = toRowCount(
      await tx
        .delete(authSessionsTable)
        .where(eq(authSessionsTable.userId, userId))
    );
    const authOneTimeTokens = toRowCount(
      await tx
        .delete(authOneTimeTokensTable)
        .where(eq(authOneTimeTokensTable.userId, userId))
    );
    const authMfaFactors = toRowCount(
      await tx
        .delete(authMfaFactorsTable)
        .where(eq(authMfaFactorsTable.userId, userId))
    );
    const authFlowStates = toRowCount(
      await tx
        .delete(authFlowStateTable)
        .where(eq(authFlowStateTable.userId, userId))
    );
    const authAuditLogEntries = toRowCount(
      await tx
        .delete(authAuditLogEntriesTable)
        .where(isAuditLogEntryAbout(userId))
    );
    return {
      authIdentities,
      authRefreshTokens,
      authSessions,
      authOneTimeTokens,
      authMfaFactors,
      authFlowStates,
      authAuditLogEntries,
    };
  }

  private async anonymizeDcp(
    { userId, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx
        .update(dcpTable)
        .set({
          email: anonymizedEmail,
          ...DELETED_ACCOUNT_NAME,
          telephone: null,
          limited: false,
          deleted: true,
        })
        .where(eq(dcpTable.id, userId))
    );
  }

  private async revokeCollectiviteAccess(
    userId: string,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx
        .update(utilisateurCollectiviteAccessTable)
        .set({ isActive: false })
        .where(eq(utilisateurCollectiviteAccessTable.userId, userId))
    );
  }

  private async clearMembreDetails(
    userId: string,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx
        .update(membreTable)
        .set({
          fonction: null,
          detailsFonction: null,
          champIntervention: null,
          estReferent: false,
        })
        .where(eq(membreTable.userId, userId))
    );
  }

  private async forgetInvitations(
    { previousEmail, anonymizedEmail }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<InvitationsReport> {
    if (!previousEmail) {
      return { deletedInvitations: 0, anonymizedInvitations: 0 };
    }
    const isAddressedToPreviousEmail = sql`lower(${invitationTable.email}) = lower(${previousEmail})`;
    const deletedInvitations = toRowCount(
      await tx
        .delete(invitationTable)
        .where(
          and(
            isAddressedToPreviousEmail,
            isNull(invitationTable.acceptedAt),
            eq(invitationTable.active, true)
          )
        )
    );
    const anonymizedInvitations = toRowCount(
      await tx
        .update(invitationTable)
        .set({ email: anonymizedEmail })
        .where(isAddressedToPreviousEmail)
    );
    return { deletedInvitations, anonymizedInvitations };
  }

  private async deleteApiKeys(
    userId: string,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx.delete(userApiKeyTable).where(eq(userApiKeyTable.userId, userId))
    );
  }

  private async deleteOidcIdentities(
    userId: string,
    tx: Transaction
  ): Promise<OidcRecordsReport> {
    const oidcInvitations = toRowCount(
      await tx
        .delete(utilisateurIdentiteOidcInvitationTable)
        .where(eq(utilisateurIdentiteOidcInvitationTable.userId, userId))
    );
    const oidcIdentities = toRowCount(
      await tx
        .delete(utilisateurIdentiteOidcTable)
        .where(eq(utilisateurIdentiteOidcTable.userId, userId))
    );
    return { oidcInvitations, oidcIdentities };
  }

  private async revokePlatformRoles(
    userId: string,
    tx: Transaction
  ): Promise<PlatformRolesReport> {
    const supportRoles = toRowCount(
      await tx
        .update(utilisateurSupportTable)
        .set({
          isSupport: false,
          isSuperAdminRoleEnabled: false,
          hasRoleTeteAdmin: false,
          hasRoleTeteAuditeur: false,
        })
        .where(eq(utilisateurSupportTable.userId, userId))
    );
    const verifications = toRowCount(
      await tx
        .update(utilisateurVerifieTable)
        .set({ verifie: false })
        .where(eq(utilisateurVerifieTable.userId, userId))
    );
    return { supportRoles, verifications };
  }

  private async forgetNotifications(
    userId: string,
    tx: Transaction
  ): Promise<NotificationsReport> {
    const deletedNotifications = toRowCount(
      await tx
        .delete(notificationTable)
        .where(
          and(
            eq(notificationTable.sendTo, userId),
            ne(notificationTable.status, NotificationStatusEnum.SENT)
          )
        )
    );
    const anonymizedNotifications = toRowCount(
      await tx
        .update(notificationTable)
        .set({ sentToEmail: null })
        .where(eq(notificationTable.sendTo, userId))
    );
    return { deletedNotifications, anonymizedNotifications };
  }

  private async logDeletion(
    { userId, origin, requestedBy }: AnonymizeUserInput,
    tx: Transaction
  ): Promise<number> {
    return toRowCount(
      await tx
        .insert(userDeletionLogTable)
        .values({ userId, origin, requestedBy })
    );
  }
}
