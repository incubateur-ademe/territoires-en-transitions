import { Injectable } from '@nestjs/common';
import { InvalidateVueNationaleCacheService } from '@tet/backend/collectivites/site/invalidate-vue-nationale-cache/invalidate-vue-nationale-cache.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { toAvancementPublic } from '@tet/domain/demarches';
import { CartographiePermissionsService } from '../cartographie-permissions.service';
import {
  CartographieError,
  CartographieErrorEnum,
} from '../cartographie.errors';
import { CartographieRepository } from '../cartographie.repository';
import { UpsertAvancementPublicInput } from './upsert-avancement-public.input';

@Injectable()
export class UpsertAvancementPublicService {
  constructor(
    private readonly permissionsService: CartographiePermissionsService,
    private readonly repository: CartographieRepository,
    private readonly transactionManager: TransactionManager,
    private readonly invalidateVueNationaleCacheService: InvalidateVueNationaleCacheService
  ) {}

  async upsert(
    {
      collectiviteId,
      collectiviteCibleId,
      status,
      date,
    }: UpsertAvancementPublicInput,
    { user }: ServiceSecondArg
  ): Promise<Result<void, CartographieError>> {
    const { canMutate, perimetre } = await this.permissionsService.getAccess(
      collectiviteId,
      { user }
    );
    if (!canMutate || !perimetre) {
      return failure(CartographieErrorEnum.UNAUTHORIZED);
    }

    const avancement = toAvancementPublic({ status, date });
    if (!avancement) return failure(CartographieErrorEnum.DATE_REQUISE);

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
      await this.repository.upsertAvancement(
        avancement,
        {
          collectiviteId: collectiviteCibleId,
          serviceCollectiviteId: collectiviteId,
          userId: user.id,
        },
        tx
      );
      return success(undefined);
    });

    if (result.success) {
      await this.invalidateVueNationaleCacheService.invalidate();
    }
    return result;
  }
}
