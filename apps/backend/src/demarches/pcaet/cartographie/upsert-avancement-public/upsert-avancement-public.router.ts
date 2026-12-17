import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { cartographieErrorConfig } from '../cartographie.errors';
import { upsertAvancementPublicInputSchema } from './upsert-avancement-public.input';
import { UpsertAvancementPublicService } from './upsert-avancement-public.service';

@Injectable()
export class UpsertAvancementPublicRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: UpsertAvancementPublicService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    cartographieErrorConfig
  );

  router = this.trpc.router({
    upsertAvancement: this.trpc.authedProcedure
      .input(upsertAvancementPublicInputSchema)
      .mutation(async ({ input, ctx }) =>
        this.getResultDataOrThrowError(
          await this.service.upsert(input, { user: ctx.user })
        )
      ),
  });
}
