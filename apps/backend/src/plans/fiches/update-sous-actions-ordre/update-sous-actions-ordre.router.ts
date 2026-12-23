import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { updateSousActionsOrdreErrorConfig } from './update-sous-actions-ordre.errors';
import { updateSousActionsOrdreInputSchema } from './update-sous-actions-ordre.input';
import { UpdateSousActionsOrdreService } from './update-sous-actions-ordre.service';

@Injectable()
export class UpdateSousActionsOrdreRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: UpdateSousActionsOrdreService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    updateSousActionsOrdreErrorConfig
  );

  router = this.trpc.router({
    updateSousActionsOrdre: this.trpc.authedProcedure
      .input(updateSousActionsOrdreInputSchema)
      .mutation(async ({ input, ctx: { user } }) => {
        const result = await this.service.updateSousActionsOrdre(input, {
          user,
        });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
