import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { CollectiviteRole } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { and, asc, eq, exists, ne, notExists } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

export type CollectiviteWithoutOtherAdmin = {
  collectiviteId: number;
  nom: string;
};

const otherAccess = alias(utilisateurCollectiviteAccessTable, 'other_access');

@Injectable()
export class ListCollectivitesWithoutOtherAdminRepository {
  private readonly logger = new Logger(
    ListCollectivitesWithoutOtherAdminRepository.name
  );

  constructor(private readonly databaseService: DatabaseService) {}

  async listCollectivitesWithoutOtherAdmin(
    userId: string
  ): Promise<Result<CollectiviteWithoutOtherAdmin[], CommonError>> {
    const db = this.databaseService.db;
    const isOtherActiveAccessToSameCollectivite = and(
      eq(
        otherAccess.collectiviteId,
        utilisateurCollectiviteAccessTable.collectiviteId
      ),
      eq(otherAccess.isActive, true),
      ne(otherAccess.userId, userId)
    );
    const otherActiveMembres = db
      .select({ id: otherAccess.id })
      .from(otherAccess)
      .where(isOtherActiveAccessToSameCollectivite);
    const otherActiveAdmins = db
      .select({ id: otherAccess.id })
      .from(otherAccess)
      .where(
        and(
          isOtherActiveAccessToSameCollectivite,
          eq(otherAccess.role, CollectiviteRole.ADMIN)
        )
      );

    try {
      const collectivites = await db
        .select({
          collectiviteId: collectiviteTable.id,
          nom: collectiviteTable.nom,
        })
        .from(utilisateurCollectiviteAccessTable)
        .innerJoin(
          collectiviteTable,
          eq(
            collectiviteTable.id,
            utilisateurCollectiviteAccessTable.collectiviteId
          )
        )
        .where(
          and(
            eq(utilisateurCollectiviteAccessTable.userId, userId),
            eq(utilisateurCollectiviteAccessTable.isActive, true),
            eq(utilisateurCollectiviteAccessTable.role, CollectiviteRole.ADMIN),
            notExists(otherActiveAdmins),
            exists(otherActiveMembres)
          )
        )
        .orderBy(asc(collectiviteTable.nom));
      return success(collectivites);
    } catch (error) {
      this.logger.error(
        `Failed to list collectivites without other admin for user ${userId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
