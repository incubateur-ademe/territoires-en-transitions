import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { estServiceAvancementPublic } from '@tet/domain/demarches';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { ReferentsPcaetRepository } from '../referents/referents-pcaet.repository';
import {
  PerimetreCouvert,
  PerimetreInstructeurRepository,
} from '../shared/perimetre-instructeur.repository';

export type CartographieAccess = {
  canRead: boolean;
  canMutate: boolean;
  perimetre: PerimetreCouvert | null;
};

const AUCUN_ACCES: CartographieAccess = {
  canRead: false,
  canMutate: false,
  perimetre: null,
};

@Injectable()
export class CartographiePermissionsService {
  constructor(
    private readonly permissionService: PermissionService,
    private readonly referentsRepository: ReferentsPcaetRepository,
    private readonly perimetreRepository: PerimetreInstructeurRepository
  ) {}

  async getAccess(
    serviceId: number,
    { user, tx }: ServiceSecondArg
  ): Promise<CartographieAccess> {
    const service = await this.referentsRepository.getCollectivite(
      serviceId,
      tx
    );
    if (!service || !estServiceAvancementPublic(service)) return AUCUN_ACCES;

    const perimetre = (
      await this.perimetreRepository.getPerimetre(serviceId, tx)
    )?.couvert;
    if (!perimetre) return AUCUN_ACCES;

    const mutate = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['DEMARCHES.PCAET.MUTATE'],
      ResourceType.COLLECTIVITE,
      { collectiviteId: serviceId },
      tx
    );
    if (mutate.success) return { canRead: true, canMutate: true, perimetre };

    const canRead =
      this.permissionService.isApiKeyAllowed(
        user,
        PermissionOperationEnum['DEMARCHES.PCAET.READ']
      ).success &&
      (await this.referentsRepository.isMembreActif(user.id, serviceId, tx));
    return canRead
      ? { canRead: true, canMutate: false, perimetre }
      : AUCUN_ACCES;
  }
}
