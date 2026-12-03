import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { updateRoleMesureErrorConfig } from './update-role-mesure.errors';
import { updateRoleMesureInputSchema } from './update-role-mesure.input';
import { UpdateRoleMesureService } from './update-role-mesure.service';

@Injectable()
export class UpdateRoleMesureRouter {
  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    updateRoleMesureErrorConfig
  );

  constructor(
    private readonly trpc: TrpcService,
    private readonly service: UpdateRoleMesureService
  ) {}

  router = this.trpc.router({
    updateRoleMesure: this.trpc.authedProcedure
      .input(updateRoleMesureInputSchema)
      .mutation(async ({ input, ctx }) =>
        this.getResultDataOrThrowError(
          await this.service.update(input, { user: ctx.user })
        )
      ),
  });
}
