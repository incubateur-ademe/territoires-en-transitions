import { Injectable, Logger } from '@nestjs/common';
import { GetUserRolesAndPermissionsService } from '@tet/backend/users/authorizations/get-user-roles-and-permissions/get-user-roles-and-permissions.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { toAnonymizedEmail } from '@tet/backend/users/models/anonymized-email.rules';
import { isHumanSession } from '@tet/backend/users/models/auth.models';
import {
  ServiceSecondArg,
  UnsafeServiceSecondArg,
} from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { FeatureFlagEnum, getErrorMessage } from '@tet/domain/utils';
import { DeleteUserError, DeleteUserErrorEnum } from './delete-user.errors';
import { DeleteUserAsSupportInput, DeleteUserInput } from './delete-user.input';
import { DeleteUserOutput } from './delete-user.output';
import { DeleteUserRepository } from './delete-user.repository';
import { isSupportAccount, toDeletionLogEntry } from './delete-user.rules';

@Injectable()
export class DeleteUserService {
  private readonly logger = new Logger(DeleteUserService.name);

  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly deleteUserRepository: DeleteUserRepository,
    private readonly permissionService: PermissionService,
    private readonly getUserRolesAndPermissionsService: GetUserRolesAndPermissionsService,
    private readonly trackingService: TrackingService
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
  ): Promise<Result<DeleteUserOutput, DeleteUserError>> {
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
  ): Promise<Result<DeleteUserOutput, DeleteUserError>> {
    const deletionLogEntry = toDeletionLogEntry(input);
    const flagSubjectId = deletionLogEntry.requestedBy ?? input.userId;
    const isDryRun = !(await this.isDeletionEnabled(flagSubjectId));
    return this.transactionManager.executeSingle<
      DeleteUserOutput,
      DeleteUserError
    >(async (transaction) => {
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
        return success({ status: 'already-erased' });
      }

      const anonymizeUserInput = {
        userId: input.userId,
        previousEmail: emailResult.data,
        anonymizedEmail,
        ...deletionLogEntry,
      };
      if (isDryRun) {
        const previewResult =
          await this.deleteUserRepository.previewAnonymization(
            anonymizeUserInput,
            transaction
          );
        if (!previewResult.success) {
          return previewResult;
        }
        return success({ status: 'dry-run', database: previewResult.data });
      }

      const erasureResult = await this.deleteUserRepository.anonymizeUser(
        anonymizeUserInput,
        transaction
      );
      if (!erasureResult.success) {
        return erasureResult;
      }
      return success({ status: 'erased', database: erasureResult.data });
    }, tx);
  }

  private isDeletionEnabled(flagSubjectId: string): Promise<boolean> {
    return this.trackingService
      .isFeatureEnabled(
        FeatureFlagEnum['IS-DELETE-USER-ENABLED'],
        flagSubjectId,
        undefined,
        { requireExplicitActivation: true }
      )
      .catch((error) => {
        this.logger.warn(
          `Deletion flag evaluation failed, erasing in dry run: ${getErrorMessage(
            error
          )}`
        );
        return false;
      });
  }
}
