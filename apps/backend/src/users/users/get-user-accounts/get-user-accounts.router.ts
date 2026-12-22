import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import {
  getUserAccountsInputSchema,
  GetUserAccountsService,
} from './get-user-accounts.service';

@Injectable()
export class GetUserAccountsRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: GetUserAccountsService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler();

  router = this.trpc.router({
    getUserAccounts: this.trpc.authedProcedure
      .input(getUserAccountsInputSchema)
      .query(async ({ input, ctx: { user } }) => {
        const result = await this.service.getUserAccounts(input, { user });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
