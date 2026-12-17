import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { cartographieErrorConfig } from '../cartographie.errors';
import { cartographieInputSchema } from '../cartographie.input';
import { ListCartographieLignesService } from './list-cartographie-lignes.service';

@Injectable()
export class ListCartographieLignesRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: ListCartographieLignesService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    cartographieErrorConfig
  );

  router = this.trpc.router({
    listLignes: this.trpc.authedProcedure
      .input(cartographieInputSchema)
      .query(async ({ input, ctx }) =>
        this.getResultDataOrThrowError(
          await this.service.list(input, { user: ctx.user })
        )
      ),
  });
}
