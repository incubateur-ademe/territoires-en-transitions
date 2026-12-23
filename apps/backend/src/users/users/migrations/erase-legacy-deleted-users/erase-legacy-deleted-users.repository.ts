import { Injectable, Logger } from '@nestjs/common';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { eq } from 'drizzle-orm';

export type DeletedUser = {
  userId: string;
  email: string | null;
};

@Injectable()
export class EraseLegacyDeletedUsersRepository {
  private readonly logger = new Logger(EraseLegacyDeletedUsersRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async listDeletedUsers(): Promise<Result<DeletedUser[], 'DATABASE_ERROR'>> {
    try {
      const deletedUsers = await this.databaseService.db
        .select({ userId: dcpTable.id, email: authUsersTable.email })
        .from(dcpTable)
        .innerJoin(authUsersTable, eq(authUsersTable.id, dcpTable.id))
        .where(eq(dcpTable.deleted, true))
        .orderBy(dcpTable.id);
      return success(deletedUsers);
    } catch (error) {
      this.logger.error('Failed to list deleted users', error);
      return failure('DATABASE_ERROR');
    }
  }
}
