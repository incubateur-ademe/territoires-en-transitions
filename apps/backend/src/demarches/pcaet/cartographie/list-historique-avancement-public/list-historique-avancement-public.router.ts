import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { cartographieErrorConfig } from '../cartographie.errors';
import { cartographieCibleInputSchema } from '../cartographie.input';
import { ListHistoriqueAvancementPublicService } from './list-historique-avancement-public.service';

@Injectable()
export class ListHistoriqueAvancementPublicRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: ListHistoriqueAvancementPublicService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    cartographieErrorConfig
  );

  router = this.trpc.router({
    listHistorique: this.trpc.authedProcedure
      .input(cartographieCibleInputSchema)
      .query(async ({ input, ctx }) =>
        this.getResultDataOrThrowError(
          await this.service.list(input, { user: ctx.user })
        )
      ),
  });
}
