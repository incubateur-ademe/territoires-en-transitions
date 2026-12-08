import { Injectable, NotFoundException } from '@nestjs/common';
import { ContextStoreService } from '@tet/backend/utils/context/context.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { Result } from '@tet/backend/utils/result.type';
import { UserRolesAndPermissions } from '@tet/domain/users';
import { toUserRolesAndPermissions } from './get-user-roles-and-permissions.adapter';
import { GetUserRolesAndPermissionsRepository } from './get-user-roles-and-permissions.repository';

@Injectable()
export class GetUserRolesAndPermissionsService {
  constructor(
    private readonly getUserPermissionsRepository: GetUserRolesAndPermissionsRepository,
    private readonly contextStoreService: ContextStoreService
  ) {}

  /**
   * Lu une fois par requête et par utilisateur, `tx` compris : aucune
   * transaction ne modifie les rôles avant de les vérifier. Le `tx` sert
   * seulement à la première lecture, pour ne pas prendre une autre connexion.
   */
  getUserRolesAndPermissions({
    userId,
    tx,
  }: {
    userId: string;
    tx?: Transaction;
  }): Promise<Result<UserRolesAndPermissions, NotFoundException>> {
    return this.contextStoreService.memoizeForRequest(
      `user-roles-and-permissions:${userId}`,
      () => this.readUserRolesAndPermissions(userId, tx)
    );
  }

  private async readUserRolesAndPermissions(
    userId: string,
    tx?: Transaction
  ): Promise<Result<UserRolesAndPermissions, NotFoundException>> {
    const platformRoles =
      await this.getUserPermissionsRepository.getPlatformRoles(userId, tx);

    if (!platformRoles) {
      return {
        success: false,
        error: new NotFoundException(`Utilisateur ${userId} non trouvé`),
      };
    }

    const [collectiviteRoles, auditRoles] = await Promise.all([
      this.getUserPermissionsRepository.getCollectiviteRoles({ userId, tx }),
      this.getUserPermissionsRepository.getAuditRoles({ userId, tx }),
    ]);

    const userPermissions = toUserRolesAndPermissions({
      platformRolesRow: platformRoles,
      collectiviteRolesRows: collectiviteRoles,
      auditRolesRows: auditRoles,
    });

    return {
      success: true,
      data: userPermissions,
    };
  }
}
