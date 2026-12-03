import { Injectable } from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import {
  HistoriqueUtilisateur,
  ListHistoriqueUtilisateurInput,
} from '@tet/domain/referentiels';
import { ResourceType } from '@tet/domain/users';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import { HistoriqueError } from '../historique.errors';
import { ListHistoriqueUtilisateurRepository } from './list-historique-utilisateur.repository';

@Injectable()
export class ListHistoriqueUtilisateurService {
  constructor(
    private readonly listHistoriqueUtilisateurRepository: ListHistoriqueUtilisateurRepository,
    private readonly permissions: PermissionService,
    private readonly collectivites: CollectivitesService
  ) {}

  async listHistoriqueUtilisateur(
    { collectiviteId }: ListHistoriqueUtilisateurInput,
    user: AuthenticatedUser
  ): Promise<Result<HistoriqueUtilisateur[], HistoriqueError>> {
    try {
      const collectivitePrivateResult =
        await this.collectivites.isPrivate(collectiviteId);
      if (!collectivitePrivateResult.success) {
        return collectivitePrivateResult;
      }

      const permissionOperation = collectivitePrivateResult.data
        ? 'collectivites.read_confidentiel'
        : 'collectivites.read';
      const permissionResult = await this.permissions.isAllowed(
        user,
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

      const contributors =
        await this.listHistoriqueUtilisateurRepository.listContributors(
          collectiviteId
        );
      return success(contributors);
    } catch (error) {
      return failure(
        CommonErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }
}
