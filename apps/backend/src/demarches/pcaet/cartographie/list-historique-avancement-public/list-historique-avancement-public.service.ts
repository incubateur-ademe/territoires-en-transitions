import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CartographiePermissionsService } from '../cartographie-permissions.service';
import {
  CartographieError,
  CartographieErrorEnum,
} from '../cartographie.errors';
import { CartographieCibleInput } from '../cartographie.input';
import {
  CartographieHistoriqueRow,
  CartographieRepository,
} from '../cartographie.repository';

@Injectable()
export class ListHistoriqueAvancementPublicService {
  constructor(
    private readonly permissionsService: CartographiePermissionsService,
    private readonly repository: CartographieRepository
  ) {}

  async list(
    { collectiviteId, collectiviteCibleId }: CartographieCibleInput,
    { user }: ServiceSecondArg
  ): Promise<Result<CartographieHistoriqueRow[], CartographieError>> {
    const { canRead, perimetre } = await this.permissionsService.getAccess(
      collectiviteId,
      { user }
    );
    if (!canRead || !perimetre) {
      return failure(CartographieErrorEnum.UNAUTHORIZED);
    }
    if (
      !(await this.repository.isDansPerimetre(collectiviteCibleId, perimetre))
    ) {
      return failure(CartographieErrorEnum.HORS_PERIMETRE);
    }
    return success(await this.repository.listHistorique(collectiviteCibleId));
  }
}
