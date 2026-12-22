import { Injectable, Logger } from '@nestjs/common';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { getErrorMessage } from '@tet/domain/utils';
import { eq } from 'drizzle-orm';

@Injectable()
export class IsUserDeletedRepository {
  private readonly logger = new Logger(IsUserDeletedRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async isUserDeleted(userId: string): Promise<Result<boolean, CommonError>> {
    try {
      const [user] = await this.databaseService.db
        .select({ deleted: dcpTable.deleted })
        .from(dcpTable)
        .where(eq(dcpTable.id, userId));
      return success(user?.deleted ?? false);
    } catch (error) {
      this.logger.error(
        `Failed to read whether user ${userId} is deleted: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
