import { Injectable } from '@nestjs/common';
import { GetUserRolesAndPermissionsService } from '@tet/backend/users/authorizations/get-user-roles-and-permissions/get-user-roles-and-permissions.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { toAnonymizedEmail } from '@tet/backend/users/models/anonymized-email.rules';
import { isHumanSession } from '@tet/backend/users/models/auth.models';
import {
  ServiceSecondArg,
  UnsafeServiceSecondArg,
} from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { DeleteUserError, DeleteUserErrorEnum } from './delete-user.errors';
import { DeleteUserAsSupportInput, DeleteUserInput } from './delete-user.input';
import { DeleteUserRepository } from './delete-user.repository';
import { isSupportAccount, toDeletionLogEntry } from './delete-user.rules';

@Injectable()
export class DeleteUserService {
  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly deleteUserRepository: DeleteUserRepository,
    private readonly permissionService: PermissionService,
    private readonly getUserRolesAndPermissionsService: GetUserRolesAndPermissionsService
  ) {}

  async isAllowedToDeleteUsers({
    user,
    tx,
  }: ServiceSecondArg): Promise<boolean> {
    const permissionResult = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['USERS.DELETE'],
      ResourceType.PLATEFORME,
      null,
      tx
    );
    if (!permissionResult.success) {
      return false;
    }

    return isHumanSession(user);
  }

  async deleteUserAsSupport(
    { userId }: DeleteUserAsSupportInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, DeleteUserError>> {
    const isAllowedToDelete = await this.isAllowedToDeleteUsers({ user, tx });
    if (!isAllowedToDelete) {
      return failure(DeleteUserErrorEnum.UNAUTHORIZED);
    }

    const accountResult =
      await this.getUserRolesAndPermissionsService.getUserRolesAndPermissions({
        userId,
        tx,
      });
    if (!accountResult.success) {
      return failure(DeleteUserErrorEnum.USER_NOT_FOUND);
    }

    if (isSupportAccount(accountResult.data)) {
      return failure(DeleteUserErrorEnum.SUPPORT_ACCOUNT_PROTECTED);
    }

    return this.deleteUser(
      { userId, origin: 'support', requestedBy: user.id },
      { tx }
    );
  }

  async deleteUser(
    input: DeleteUserInput,
    { tx }: UnsafeServiceSecondArg = {}
  ): Promise<Result<void, DeleteUserError>> {
    return this.transactionManager.executeSingle<void, DeleteUserError>(
      async (transaction) => {
        const emailResult = await this.deleteUserRepository.lockUserEmail(
          input.userId,
          transaction
        );
        if (!emailResult.success) {
          return emailResult;
        }

        const anonymizedEmail = toAnonymizedEmail(input.userId);
        const isAlreadyErased = emailResult.data === anonymizedEmail;
        if (isAlreadyErased) {
          return success(undefined);
        }

        return this.deleteUserRepository.anonymizeUser(
          {
            userId: input.userId,
            previousEmail: emailResult.data,
            anonymizedEmail,
            ...toDeletionLogEntry(input),
          },
          transaction
        );
      },
      tx
    );
  }
}
