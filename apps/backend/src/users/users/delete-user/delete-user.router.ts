import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { deleteUserErrorConfig } from './delete-user.errors';
import { deleteUserAsSupportInputSchema } from './delete-user.input';
import { DeleteUserService } from './delete-user.service';

@Injectable()
export class DeleteUserRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly deleteUserService: DeleteUserService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    deleteUserErrorConfig
  );

  router = this.trpc.router({
    delete: this.trpc.authedProcedure
      .input(deleteUserAsSupportInputSchema)
      .mutation(async ({ input, ctx: { user } }) => {
        const result = await this.deleteUserService.deleteUserAsSupport(input, {
          user,
        });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
