import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { setUserDeactivatedErrorConfig } from './set-user-deactivated.errors';
import {
  setUserDeactivatedInputSchema,
  SetUserDeactivatedService,
} from './set-user-deactivated.service';

@Injectable()
export class SetUserDeactivatedRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: SetUserDeactivatedService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    setUserDeactivatedErrorConfig
  );

  router = this.trpc.router({
    setUserDeactivated: this.trpc.authedProcedure
      .input(setUserDeactivatedInputSchema)
      .mutation(async ({ input, ctx: { user } }) => {
        const result = await this.service.setUserDeactivated(input, { user });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
