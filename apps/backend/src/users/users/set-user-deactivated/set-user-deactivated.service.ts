import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { utilisateurSupportTable } from '@tet/backend/users/authorizations/roles/utilisateur-support.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { authSessionsTable } from '@tet/backend/users/models/auth-user-records.table';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { ResourceType } from '@tet/domain/users';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  SetUserDeactivatedError,
  SetUserDeactivatedErrorEnum,
} from './set-user-deactivated.errors';

export const setUserDeactivatedInputSchema = z.object({
  userId: z.uuid(),
  isDeactivated: z.boolean(),
});

export type SetUserDeactivatedInput = z.infer<
  typeof setUserDeactivatedInputSchema
>;

// GoTrue refuse connexion et rafraîchissement de session tant que
// `banned_until` est dans le futur ; même date que les comptes système bannis.
const BANNED_UNTIL_FOREVER = '2099-12-31T23:59:59Z';

@Injectable()
export class SetUserDeactivatedService {
  constructor(
    private readonly permissionService: PermissionService,
    private readonly transactionManager: TransactionManager
  ) {}

  /**
   * Désactiver coupe l'accès : connexion, sessions en cours, droits sur les
   * collectivités. Réactiver ne rend que la connexion : on ne sait pas quels
   * droits la désactivation a retirés.
   */
  async setUserDeactivated(
    { userId, isDeactivated }: SetUserDeactivatedInput,
    { user }: ServiceSecondArg
  ): Promise<Result<void, SetUserDeactivatedError>> {
    const permission = await this.permissionService.isAllowed(
      user,
      'users.mutate',
      ResourceType.PLATEFORME,
      null
    );
    if (!permission.success) {
      return failure(SetUserDeactivatedErrorEnum.UNAUTHORIZED);
    }

    if (isDeactivated && userId === user.id) {
      return failure(SetUserDeactivatedErrorEnum.CANNOT_DEACTIVATE_SELF);
    }

    return this.transactionManager.executeSingle(async (tx) => {
      const [account] = await tx
        .select({ limited: dcpTable.limited, deleted: dcpTable.deleted })
        .from(dcpTable)
        .where(eq(dcpTable.id, userId))
        .for('update');

      if (!account) {
        return failure(SetUserDeactivatedErrorEnum.NOT_FOUND);
      }
      if (account.deleted) {
        return failure(SetUserDeactivatedErrorEnum.USER_DELETED);
      }

      if (!isDeactivated) {
        await tx
          .update(dcpTable)
          .set({ limited: false })
          .where(eq(dcpTable.id, userId));
        await tx
          .update(authUsersTable)
          .set({ bannedUntil: null })
          .where(eq(authUsersTable.id, userId));
        return success(undefined);
      }

      await tx
        .update(dcpTable)
        .set({ limited: true })
        .where(eq(dcpTable.id, userId));
      await tx
        .update(authUsersTable)
        .set({ bannedUntil: BANNED_UNTIL_FOREVER })
        .where(eq(authUsersTable.id, userId));
      await tx
        .update(utilisateurCollectiviteAccessTable)
        .set({ isActive: false, modifiedAt: sql`now()` })
        .where(
          and(
            eq(utilisateurCollectiviteAccessTable.userId, userId),
            eq(utilisateurCollectiviteAccessTable.isActive, true)
          )
        );
      // Réactiver ne doit pas rendre un rôle plateforme sans décision explicite
      await tx
        .update(utilisateurSupportTable)
        .set({
          isSupport: false,
          isSuperAdminRoleEnabled: false,
          hasRoleTeteAdmin: false,
          hasRoleTeteAuditeur: false,
        })
        .where(eq(utilisateurSupportTable.userId, userId));
      // Les refresh tokens suivent leur session (on delete cascade)
      await tx
        .delete(authSessionsTable)
        .where(eq(authSessionsTable.userId, userId));

      return success(undefined);
    });
  }
}
