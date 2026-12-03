import { Injectable, Logger } from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { TagWithCollectiviteId } from '@tet/domain/collectivites';
import { ResourceType } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { AuthUser } from '../../users/models/auth.models';
import { DatabaseService } from '../../utils/database/database.service';
import { failure, Result, success } from '../../utils/result.type';
import { CommonErrorEnum } from '../../utils/trpc/common-errors';
import { groupementCollectiviteTable } from '../shared/models/groupement-collectivite.table';
import { categorieTagTable } from '../tags/categorie-tag.table';
import { ListCategoriesError } from './list-categories.errors';

@Injectable()
export default class ListCategoriesService {
  private readonly logger = new Logger(ListCategoriesService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly collectiviteService: CollectivitesService
  ) {}

  /**
   * Récupère les catégories possibles pour une collectivité
   * @param collectiviteId
   * @param withPredefinedTags vrai pour inclure les tags prédéfinis par TeT
   * @param tokenInfo
   */
  async listCategories(
    collectiviteId: number,
    withPredefinedTags: boolean,
    tokenInfo: AuthUser
  ): Promise<Result<TagWithCollectiviteId[], ListCategoriesError>> {
    try {
      const collectivitePrivateResult =
        await this.collectiviteService.isPrivate(collectiviteId);
      if (!collectivitePrivateResult.success) {
        return collectivitePrivateResult;
      }

      const permissionOperation = collectivitePrivateResult.data
        ? 'collectivites.read_confidentiel'
        : 'collectivites.read';
      const permissionResult = await this.permissionService.isAllowed(
        tokenInfo,
        permissionOperation,
        ResourceType.COLLECTIVITE,
        { collectiviteId }
      );
      if (!permissionResult.success) {
        return failure(
          CommonErrorEnum.UNAUTHORIZED,
          permissionResult.cause ??
            new Error(`Droits insuffisants (${permissionOperation}).`)
        );
      }

      const groupements = this.databaseService.db
        .selectDistinct({
          groupementId: groupementCollectiviteTable.groupementId,
        })
        .from(groupementCollectiviteTable)
        .where(eq(groupementCollectiviteTable.collectiviteId, collectiviteId));

      const categories = await this.databaseService.db
        .select({
          id: categorieTagTable.id,
          nom: categorieTagTable.nom,
          collectiviteId: categorieTagTable.collectiviteId,
        })
        .from(categorieTagTable)
        .where(
          withPredefinedTags
            ? and(
                or(
                  and(
                    isNull(categorieTagTable.collectiviteId),
                    isNull(categorieTagTable.groupementId)
                  ),
                  eq(categorieTagTable.collectiviteId, collectiviteId),
                  inArray(categorieTagTable.groupementId, groupements)
                ),
                eq(categorieTagTable.visible, true)
              )
            : eq(categorieTagTable.collectiviteId, collectiviteId)
        );

      return success(categories as TagWithCollectiviteId[]);
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture des catégories de la collectivité ${collectiviteId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(
        CommonErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }
}
