import { Injectable } from '@nestjs/common';
import { InvalidateVueNationaleCacheService } from '@tet/backend/collectivites/site/invalidate-vue-nationale-cache/invalidate-vue-nationale-cache.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { CartographiePermissionsService } from '../cartographie-permissions.service';
import {
  CartographieError,
  CartographieErrorEnum,
} from '../cartographie.errors';
import { CartographieCibleInput } from '../cartographie.input';
import { CartographieRepository } from '../cartographie.repository';

@Injectable()
export class DeleteAvancementPublicService {
  constructor(
    private readonly permissionsService: CartographiePermissionsService,
    private readonly repository: CartographieRepository,
    private readonly transactionManager: TransactionManager,
    private readonly invalidateVueNationaleCacheService: InvalidateVueNationaleCacheService
  ) {}

  async delete(
    { collectiviteId, collectiviteCibleId }: CartographieCibleInput,
    { user }: ServiceSecondArg
  ): Promise<Result<void, CartographieError>> {
    const { canMutate, perimetre } = await this.permissionsService.getAccess(
      collectiviteId,
      { user }
    );
    if (!canMutate || !perimetre) {
      return failure(CartographieErrorEnum.UNAUTHORIZED);
    }

    const result = await this.transactionManager.executeSingle<
      void,
      CartographieError
    >(async (tx) => {
      const dansLePerimetre = await this.repository.isDansPerimetre(
        collectiviteCibleId,
        perimetre,
        tx
      );
      if (!dansLePerimetre)
        return failure(CartographieErrorEnum.HORS_PERIMETRE);
      const deleted = await this.repository.deleteAvancement(
        {
          collectiviteId: collectiviteCibleId,
          serviceCollectiviteId: collectiviteId,
          userId: user.id,
        },
        tx
      );
      return deleted
        ? success(undefined)
        : failure(CartographieErrorEnum.AVANCEMENT_NOT_FOUND);
    });

    if (result.success) {
      await this.invalidateVueNationaleCacheService.invalidate();
    }
    return result;
  }
}
