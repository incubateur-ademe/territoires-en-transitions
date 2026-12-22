import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import {
  setUserVerifiedInputSchema,
  SetUserVerifiedService,
} from './set-user-verified.service';

@Injectable()
export class SetUserVerifiedRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: SetUserVerifiedService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler();

  router = this.trpc.router({
    setUserVerified: this.trpc.authedProcedure
      .input(setUserVerifiedInputSchema)
      .mutation(async ({ input, ctx: { user } }) => {
        const result = await this.service.setUserVerified(input, { user });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
