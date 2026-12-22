import { Injectable, Logger } from '@nestjs/common';
import {
  authUsersTable,
  isBannedSql,
} from '@tet/backend/users/models/auth-users.table';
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
export class IsUserBlockedRepository {
  private readonly logger = new Logger(IsUserBlockedRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Compte supprimé, désactivé ou banni. `dcp` est modifiable par son
   * propriétaire (RLS) : le bannissement GoTrue, hors de sa portée, fait foi
   * pour un compte désactivé.
   */
  async isUserBlocked(userId: string): Promise<Result<boolean, CommonError>> {
    try {
      const [account] = await this.databaseService.db
        .select({
          deleted: dcpTable.deleted,
          limited: dcpTable.limited,
          isBanned: isBannedSql,
        })
        .from(authUsersTable)
        .leftJoin(dcpTable, eq(dcpTable.id, authUsersTable.id))
        .where(eq(authUsersTable.id, userId));
      return success(
        account !== undefined &&
          (account.isBanned || !!account.deleted || !!account.limited)
      );
    } catch (error) {
      this.logger.error(
        `Failed to read whether user ${userId} is blocked: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
