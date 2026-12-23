import { INestApplicationContext, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CollectivitePreferencesRepository } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.repository';
import { GetUserRolesAndPermissionsRepository } from '@tet/backend/users/authorizations/get-user-roles-and-permissions/get-user-roles-and-permissions.repository';
import { GetUserRolesAndPermissionsService } from '@tet/backend/users/authorizations/get-user-roles-and-permissions/get-user-roles-and-permissions.service';
import { PermissionRepository } from '@tet/backend/users/authorizations/permission.repository';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { toAnonymizedEmail } from '@tet/backend/users/models/anonymized-email.rules';
import { DeleteUserRepository } from '@tet/backend/users/users/delete-user/delete-user.repository';
import { DeleteUserService } from '@tet/backend/users/users/delete-user/delete-user.service';
import { ConfigurationModule } from '@tet/backend/utils/config/configuration.module';
import { ContextStoreService } from '@tet/backend/utils/context/context.service';
import { DatabaseModule } from '@tet/backend/utils/database/database.module';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionModule } from '@tet/backend/utils/transaction/transaction.module';
import { hasRole, PlatformRole } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { z } from 'zod';
import {
  DeletedUser,
  EraseLegacyDeletedUsersRepository,
} from './erase-legacy-deleted-users.repository';

const SCRIPT_NAME = 'erase-legacy-deleted-users';

const logger = new Logger(SCRIPT_NAME);

@Module({
  imports: [ConfigurationModule, DatabaseModule, TransactionModule],
  providers: [
    ContextStoreService,
    CollectivitePreferencesRepository,
    GetUserRolesAndPermissionsRepository,
    GetUserRolesAndPermissionsService,
    PermissionRepository,
    PermissionService,
    DeleteUserRepository,
    DeleteUserService,
    EraseLegacyDeletedUsersRepository,
  ],
})
export class EraseLegacyDeletedUsersModule {}

type EraseLegacyDeletedUsersSummary = {
  toEraseUserIds: string[];
  failedUserIds: string[];
};

type EraseLegacyDeletedUsersError =
  | 'REQUESTED_BY_NOT_SUPPORT'
  | 'DATABASE_ERROR';

function isNotErasedYet({ userId, email }: DeletedUser): boolean {
  return email !== toAnonymizedEmail(userId);
}

async function isSupportAgent(
  app: INestApplicationContext,
  userId: string
): Promise<boolean> {
  const rolesResult = await app
    .get(GetUserRolesAndPermissionsService)
    .getUserRolesAndPermissions({ userId });
  if (!rolesResult.success) {
    return false;
  }
  return hasRole(rolesResult.data, PlatformRole.SUPPORT);
}

async function eraseOneAfterAnother(
  deleteUserService: DeleteUserService,
  { userIds, requestedBy }: { userIds: string[]; requestedBy: string }
): Promise<string[]> {
  return userIds.reduce<Promise<string[]>>(
    async (previousFailedUserIds, userId) => {
      const failedUserIds = await previousFailedUserIds;
      const deleteResult = await deleteUserService.deleteUser({
        userId,
        origin: 'support',
        requestedBy,
      });
      if (deleteResult.success) {
        return failedUserIds;
      }
      logger.error(`Failed to erase user ${userId}: ${deleteResult.error}`);
      return [...failedUserIds, userId];
    },
    Promise.resolve([])
  );
}

export async function runEraseLegacyDeletedUsers(
  app: INestApplicationContext,
  { confirm, requestedBy }: { confirm: boolean; requestedBy: string }
): Promise<
  Result<EraseLegacyDeletedUsersSummary, EraseLegacyDeletedUsersError>
> {
  const isRequestedBySupport = await isSupportAgent(app, requestedBy);
  if (!isRequestedBySupport) {
    return failure('REQUESTED_BY_NOT_SUPPORT');
  }

  const deletedUsersResult = await app
    .get(EraseLegacyDeletedUsersRepository)
    .listDeletedUsers();
  if (!deletedUsersResult.success) {
    return deletedUsersResult;
  }
  const toEraseUserIds = deletedUsersResult.data
    .filter(isNotErasedYet)
    .map(({ userId }) => userId);
  if (!confirm) {
    return success({ toEraseUserIds, failedUserIds: [] });
  }

  const failedUserIds = await eraseOneAfterAnother(app.get(DeleteUserService), {
    userIds: toEraseUserIds,
    requestedBy,
  });
  return success({ toEraseUserIds, failedUserIds });
}

const errorMessages: Record<EraseLegacyDeletedUsersError, string> = {
  REQUESTED_BY_NOT_SUPPORT: 'the requester is not a support account',
  DATABASE_ERROR: 'the deleted users could not be listed',
};

const parseArgs = (
  argv: string[]
): { confirm: boolean; requestedBy: string } => {
  const requestedByArg = argv
    .find((arg) => arg.startsWith('--requested-by='))
    ?.split('=')[1];
  const requestedBy = z.uuid().toLowerCase().safeParse(requestedByArg);
  if (!requestedBy.success) {
    throw new Error(
      `--requested-by=<support account id> expected, received: ${requestedByArg}`
    );
  }
  return { confirm: argv.includes('--confirm'), requestedBy: requestedBy.data };
};

async function main(): Promise<void> {
  const { confirm, requestedBy } = parseArgs(process.argv.slice(2));
  logger.log(
    `${
      confirm ? 'Writing' : 'Dry run (add --confirm to write)'
    }, requested by ${requestedBy}`
  );

  const app = await NestFactory.createApplicationContext(
    EraseLegacyDeletedUsersModule
  );
  try {
    const eraseResult = await runEraseLegacyDeletedUsers(app, {
      confirm,
      requestedBy,
    });
    if (!eraseResult.success) {
      logger.error(`Aborted: ${errorMessages[eraseResult.error]}`);
      process.exitCode = 1;
      return;
    }
    const { toEraseUserIds, failedUserIds } = eraseResult.data;
    if (!confirm) {
      logger.log(
        `${toEraseUserIds.length} users to erase: ${toEraseUserIds.join(', ')}`
      );
      return;
    }
    logger.log(
      `${toEraseUserIds.length - failedUserIds.length} users erased, ${
        failedUserIds.length
      } failed`
    );
    if (failedUserIds.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

if (process.argv[1]?.includes(SCRIPT_NAME)) {
  main().catch((error: unknown) => {
    logger.error(`Failed: ${getErrorMessage(error)}`);
    process.exitCode = 1;
  });
}
