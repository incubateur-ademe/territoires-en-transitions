import { Injectable } from '@nestjs/common';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { CartographiePermissionsService } from '../cartographie-permissions.service';
import { cartographieInputSchema } from '../cartographie.input';

@Injectable()
export class GetCartographieAccessRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly permissionsService: CartographiePermissionsService
  ) {}

  router = this.trpc.router({
    getAccess: this.trpc.authedProcedure
      .input(cartographieInputSchema)
      .query(async ({ input, ctx }) => {
        const { canRead, canMutate } = await this.permissionsService.getAccess(
          input.collectiviteId,
          { user: ctx.user }
        );
        return { canRead, canMutate };
      }),
  });
}
