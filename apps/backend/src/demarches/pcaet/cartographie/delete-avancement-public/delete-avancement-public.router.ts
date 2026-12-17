import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { cartographieErrorConfig } from '../cartographie.errors';
import { cartographieCibleInputSchema } from '../cartographie.input';
import { DeleteAvancementPublicService } from './delete-avancement-public.service';

@Injectable()
export class DeleteAvancementPublicRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: DeleteAvancementPublicService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    cartographieErrorConfig
  );

  router = this.trpc.router({
    deleteAvancement: this.trpc.authedProcedure
      .input(cartographieCibleInputSchema)
      .mutation(async ({ input, ctx }) =>
        this.getResultDataOrThrowError(
          await this.service.delete(input, { user: ctx.user })
        )
      ),
  });
}
