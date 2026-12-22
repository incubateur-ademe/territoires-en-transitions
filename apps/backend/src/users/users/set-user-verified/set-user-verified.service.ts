import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { UpdateUserRoleService } from '@tet/backend/users/authorizations/update-user-role/update-user-role.service';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { ResourceType } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

export const setUserVerifiedInputSchema = z.object({ userId: z.uuid() });

export type SetUserVerifiedInput = z.infer<typeof setUserVerifiedInputSchema>;

@Injectable()
export class SetUserVerifiedService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly updateUserRoleService: UpdateUserRoleService
  ) {}

  async setUserVerified(
    { userId }: SetUserVerifiedInput,
    { user }: ServiceSecondArg
  ): Promise<Result<void, CommonError>> {
    const permission = await this.permissionService.isAllowed(
      user,
      'users.mutate',
      ResourceType.PLATEFORME,
      null
    );
    if (!permission.success) {
      return failure(CommonErrorEnum.UNAUTHORIZED);
    }

    const [account] = await this.databaseService.db
      .select({ id: dcpTable.id })
      .from(dcpTable)
      .where(eq(dcpTable.id, userId))
      .limit(1);
    if (!account) {
      return failure(CommonErrorEnum.NOT_FOUND);
    }

    await this.updateUserRoleService.setIsVerified(userId, true);
    return success(undefined);
  }
}
