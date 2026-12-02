import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';

@Injectable()
export class LabellisationDocumentsPermissionService {
  constructor(private readonly permissionService: PermissionService) {}

  async canMutate(
    { collectiviteId }: { collectiviteId: number },
    { user, tx }: ServiceSecondArg
  ): Promise<boolean> {
    const permissionResult = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['REFERENTIELS.LABELLISATIONS.MUTATE_DOCUMENTS'],
      ResourceType.COLLECTIVITE,
      { collectiviteId },
      tx
    );

    return permissionResult.success;
  }

  /**
   * L'opération figure-t-elle dans la liste d'une clé d'API ? À vérifier avant
   * tout repli qui ne passe pas par `isAllowed` (assignation d'auditeur).
   */
  isApiKeyAllowedToMutate(user: ServiceSecondArg['user']): boolean {
    return this.permissionService.isApiKeyAllowed(
      user,
      PermissionOperationEnum['REFERENTIELS.LABELLISATIONS.MUTATE_DOCUMENTS']
    ).success;
  }
}
