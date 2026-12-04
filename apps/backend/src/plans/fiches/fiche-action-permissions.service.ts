import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import {
  FicheAccessMode,
  FicheAccessModeEnum,
} from '@tet/backend/plans/fiches/share-fiches/fiche-access-mode.enum';
import { ShareFicheService } from '@tet/backend/plans/fiches/share-fiches/share-fiche.service';
import {
  NonReferentielPermissionOperation,
  PermissionService,
} from '@tet/backend/users/authorizations/permission.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { getDataOrThrow } from '@tet/backend/utils/result.type';
import { Fiche, FicheWithRelations } from '@tet/domain/plans';
import {
  hasPermission,
  PermissionOperationEnum,
  ResourceType,
} from '@tet/domain/users';
import { and, eq, getTableColumns, isNotNull, sql } from 'drizzle-orm';
import { GetUserRolesAndPermissionsService } from '../../users/authorizations/get-user-roles-and-permissions/get-user-roles-and-permissions.service';
import { AuthenticatedUser, AuthUser } from '../../users/models/auth.models';
import { ficheActionSharingTable } from './share-fiches/fiche-action-sharing.table';
import { ficheActionPiloteTable } from './shared/models/fiche-action-pilote.table';
import { ficheActionTable } from './shared/models/fiche-action.table';

@Injectable()
export default class FicheActionPermissionsService {
  private readonly logger = new Logger(FicheActionPermissionsService.name);

  constructor(
    private readonly permissionService: PermissionService,
    private readonly getUserPermissionsService: GetUserRolesAndPermissionsService,
    private readonly databaseService: DatabaseService,
    private readonly shareFicheService: ShareFicheService,
    private readonly collectivitesService: CollectivitesService
  ) {}

  /** Renvoi une fiche à partir de son id */
  async getFicheFromId(ficheId: number, tx?: Transaction) {
    const rows = await (tx ?? this.databaseService.db)
      .select({
        ...getTableColumns(ficheActionTable),
      })
      .from(ficheActionTable)
      .where(eq(ficheActionTable.id, ficheId));
    return rows?.[0] ?? null;
  }

  async getPiloteUserIdsForFiche(
    ficheId: number,
    tx?: Transaction
  ): Promise<string[]> {
    const rows = await (tx ?? this.databaseService.db)
      .select({
        userId: sql<string>`${ficheActionPiloteTable.userId}`,
      })
      .from(ficheActionPiloteTable)
      .where(
        and(
          eq(ficheActionPiloteTable.ficheId, ficheId),
          isNotNull(ficheActionPiloteTable.userId)
        )
      );
    return rows.map((row) => row.userId);
  }

  async isAllowedByFicheSharings(
    fiche: Pick<
      FicheWithRelations,
      'id' | 'collectiviteId' | 'sharedWithCollectivites'
    >,
    operation: NonReferentielPermissionOperation,
    tokenInfo: AuthUser,
    doNotThrow?: boolean,
    tx?: Transaction
  ): Promise<FicheAccessMode | null> {
    if (
      fiche.sharedWithCollectivites &&
      fiche.sharedWithCollectivites?.length > 0
    ) {
      this.logger.log(
        `Fiche ${fiche.id} partagée avec ${fiche.sharedWithCollectivites.length} collectivités, vérification des accès pour ces collectivités`
      );

      // TODO: optimize by  querying all collectivites access in one query
      const isAllowedPromises = fiche.sharedWithCollectivites.map((sharing) =>
        this.permissionService.isAllowed(
          tokenInfo,
          operation,
          ResourceType.COLLECTIVITE,
          { collectiviteId: sharing.id },
          tx
        )
      );
      const isAllowedResults = await Promise.all(isAllowedPromises);
      const isAllowed = isAllowedResults.some((result) => result.success);
      if (isAllowed) {
        return FicheAccessModeEnum.SHARED;
      }
    }

    if (doNotThrow) {
      return null;
    } else {
      throw new ForbiddenException(
        `Droits insuffisants, l'utilisateur ${tokenInfo.id} n'a pas l'autorisation ${operation} sur la ressource Collectivité ${fiche.collectiviteId}`
      );
    }
  }

  private async isAllowedByFicheIdSharings(
    fiche: Pick<Fiche, 'id' | 'collectiviteId'>,
    operation: NonReferentielPermissionOperation,
    tokenInfo: AuthUser,
    tx?: Transaction,
    doNotThrow?: boolean
  ): Promise<FicheAccessMode | null> {
    const sharings = await this.shareFicheService.listFicheSharings(
      fiche.id,
      tx
    );

    const ficheWithSharings: Pick<
      FicheWithRelations,
      'id' | 'collectiviteId' | 'sharedWithCollectivites'
    > = {
      ...fiche,
      sharedWithCollectivites: sharings.map((sharing) => ({
        id: sharing.collectiviteId,
        nom: '', // Not needed
      })),
    };

    return this.isAllowedByFicheSharings(
      ficheWithSharings,
      operation,
      tokenInfo,
      doNotThrow,
      tx
    );
  }

  async canReadFicheObject(
    fiche: FicheWithRelations,
    tokenInfo: AuthUser,
    doNotThrow?: boolean,
    tx?: Transaction
  ): Promise<FicheAccessMode | null> {
    return this.resolveReadAccess(
      fiche,
      tokenInfo,
      (operation) =>
        this.isAllowedByFicheSharings(
          fiche,
          operation,
          tokenInfo,
          doNotThrow,
          tx
        ),
      tx
    );
  }

  /** Détermine si un utilisateur peut lire une fiche */
  async canReadFiche(
    ficheId: number,
    tokenInfo: AuthUser
  ): Promise<FicheAccessMode | null> {
    const fiche = await this.getFicheFromId(ficheId);
    if (!fiche) {
      throw new NotFoundException(`Action non trouvée pour l'id ${ficheId}`);
    }

    return this.resolveReadAccess(fiche, tokenInfo, (operation) =>
      this.isAllowedByFicheIdSharings(fiche, operation, tokenInfo)
    );
  }

  private async resolveReadAccess(
    fiche: Pick<Fiche, 'collectiviteId' | 'restreint'>,
    tokenInfo: AuthUser,
    checkSharings: (
      operation: NonReferentielPermissionOperation
    ) => Promise<FicheAccessMode | null>,
    tx?: Transaction
  ): Promise<FicheAccessMode | null> {
    // Le droit de visite ne donne accès ni à une fiche confidentielle ni
    // à une fiche d'une collectivité privée, même via un partage.
    const restreint =
      fiche.restreint ||
      getDataOrThrow(
        await this.collectivitesService.isPrivate(fiche.collectiviteId, tx)
      );
    const operation = this.getReadFichePermission({ restreint });
    const directPermission = await this.permissionService.isAllowed(
      tokenInfo,
      operation,
      ResourceType.COLLECTIVITE,
      { collectiviteId: fiche.collectiviteId },
      tx
    );
    return directPermission.success
      ? FicheAccessModeEnum.DIRECT
      : checkSharings(operation);
  }

  getReadFichePermission(
    fiche: Pick<Fiche, 'restreint'>
  ): NonReferentielPermissionOperation {
    return fiche.restreint
      ? 'plans.fiches.read_confidentiel'
      : 'plans.fiches.read';
  }

  async hasReadFichePermission(
    fiche: Pick<Fiche, 'collectiviteId' | 'restreint'>,
    tokenInfo: AuthUser,
    doNotThrow?: boolean,
    tx?: Transaction
  ): Promise<boolean> {
    const permissionResult = await this.permissionService.isAllowed(
      tokenInfo,
      this.getReadFichePermission(fiche),
      ResourceType.COLLECTIVITE,
      { collectiviteId: fiche.collectiviteId },
      tx
    );
    if (!permissionResult.success && !doNotThrow) {
      this.permissionService.throwForbiddenException(
        tokenInfo,
        this.getReadFichePermission(fiche),
        ResourceType.COLLECTIVITE,
        { collectiviteId: fiche.collectiviteId }
      );
    }
    return permissionResult.success;
  }

  async canDeleteFiche(
    ficheId: number,
    user: AuthenticatedUser,
    doNotThrow?: boolean
  ): Promise<boolean> {
    const fiche = await this.getFicheFromId(ficheId);
    if (!fiche) {
      throw new NotFoundException(`Action non trouvée pour l'id ${ficheId}`);
    }

    const operation = PermissionOperationEnum['PLANS.FICHES.DELETE'];
    const resourceId = { collectiviteId: fiche.collectiviteId };

    // La liste d'opérations de la clé s'applique aussi au fallback parent-pilote.
    if (!this.permissionService.isApiKeyAllowed(user, operation).success) {
      if (!doNotThrow) {
        throw new ForbiddenException(
          `Droits insuffisants, la clé d'api n'a pas l'autorisation ${operation}.`
        );
      }
      return false;
    }

    // Vérifie d'abord la permission directe de suppression au niveau
    // collectivité.
    const directDeletePermissionResult = await this.permissionService.isAllowed(
      user,
      operation,
      ResourceType.COLLECTIVITE,
      resourceId
    );
    if (directDeletePermissionResult.success) {
      return true;
    }

    // Fallback : un contributeur pilote de la fiche parente peut supprimer
    // ses sous-actions, par symétrie avec `canWriteFiche`.
    if (fiche.parentId) {
      const userPermissionsResult =
        await this.getUserPermissionsService.getUserRolesAndPermissions({
          userId: user.id,
        });
      if (userPermissionsResult.success) {
        const userPermissions = userPermissionsResult.data;
        if (
          hasPermission(userPermissions, 'plans.fiches.update_piloted_by_me', {
            collectiviteId: fiche.collectiviteId,
          })
        ) {
          const parentPiloteUserIds = await this.getPiloteUserIdsForFiche(
            fiche.parentId
          );
          if (parentPiloteUserIds.includes(user.id)) {
            return true;
          }
        }
      }
    }

    if (!doNotThrow) {
      this.permissionService.throwForbiddenException(
        user,
        operation,
        ResourceType.COLLECTIVITE,
        resourceId
      );
    }
    return false;
  }

  /** Détermine si un utilisateur peut modifier une fiche */
  async canWriteFiche(
    ficheId: number,
    user: AuthenticatedUser,
    tx?: Transaction,
    doNotThrow?: boolean
  ): Promise<FicheAccessMode | null> {
    const fiche = await this.getFicheFromId(ficheId, tx);
    if (!fiche) {
      const notFoundMessage = `Action non trouvée pour l'id ${ficheId}`;
      if (doNotThrow) {
        this.logger.warn(notFoundMessage);
        return null;
      }
      throw new NotFoundException(notFoundMessage);
    }

    const userPermissionsResult =
      await this.getUserPermissionsService.getUserRolesAndPermissions({
        userId: user.id,
        tx,
      });

    if (!userPermissionsResult.success) {
      const notAllowedMessage = `Droits insuffisants, l'utilisateur ${user.id} n'a pas les droits pour modifier la fiche ${ficheId}`;
      if (doNotThrow) {
        this.logger.warn(notAllowedMessage);
        return null;
      }
      throw new ForbiddenException(notAllowedMessage);
    }

    const userPermissions = userPermissionsResult.data;

    // Les rôles sont ceux du propriétaire : une clé API n'en hérite que pour
    // les opérations de sa liste.
    const keyAllowsUpdate = this.permissionService.isApiKeyAllowed(
      user,
      'plans.fiches.update'
    ).success;
    const keyAllowsPilotedUpdate =
      keyAllowsUpdate ||
      this.permissionService.isApiKeyAllowed(
        user,
        'plans.fiches.update_piloted_by_me'
      ).success;

    if (
      keyAllowsUpdate &&
      hasPermission(userPermissions, 'plans.fiches.update', {
        collectiviteId: fiche.collectiviteId,
      })
    ) {
      return FicheAccessModeEnum.DIRECT;
    }

    if (
      keyAllowsPilotedUpdate &&
      hasPermission(userPermissions, 'plans.fiches.update_piloted_by_me', {
        collectiviteId: fiche.collectiviteId,
      })
    ) {
      const piloteUserIds = await this.getPiloteUserIdsForFiche(ficheId, tx);
      if (piloteUserIds.includes(user.id)) {
        return FicheAccessModeEnum.DIRECT;
      }
      // Un pilote de la fiche parente peut modifier ses sous-actions.
      if (fiche.parentId) {
        const parentPiloteUserIds = await this.getPiloteUserIdsForFiche(
          fiche.parentId,
          tx
        );
        if (parentPiloteUserIds.includes(user.id)) {
          return FicheAccessModeEnum.DIRECT;
        }
      }
    }

    return this.isAllowedByFicheIdSharings(
      fiche,
      'plans.fiches.update',
      user,
      tx,
      doNotThrow
    );
  }

  /** Le droit d'écriture ne suffit pas à rattacher une fiche à une autre collectivité. */
  async canLinkFicheToCollectivite(
    ficheId: number,
    collectiviteId: number,
    user: AuthenticatedUser,
    tx?: Transaction
  ): Promise<boolean> {
    const ficheQuery = (tx ?? this.databaseService.db)
      .select()
      .from(ficheActionTable)
      .where(eq(ficheActionTable.id, ficheId));
    // Sérialise les liaisons dès l'autorisation, sans convertir ensuite deux
    // verrous SHARE concurrents en verrous d'écriture (risque de deadlock).
    // Une suppression ou révocation concurrente attend aussi la fin de la liaison.
    const [fiche] = await (tx ? ficheQuery.for('no key update') : ficheQuery);
    if (!fiche || fiche.deleted) return false;

    if (fiche.collectiviteId !== collectiviteId) {
      const sharingQuery = (tx ?? this.databaseService.db)
        .select({ ficheId: ficheActionSharingTable.ficheId })
        .from(ficheActionSharingTable)
        .where(
          and(
            eq(ficheActionSharingTable.ficheId, ficheId),
            eq(ficheActionSharingTable.collectiviteId, collectiviteId)
          )
        );
      const [sharing] = await (tx ? sharingQuery.for('share') : sharingQuery);
      if (!sharing) return false;
    }

    return (await this.canWriteFiche(ficheId, user, tx, true)) !== null;
  }
}
