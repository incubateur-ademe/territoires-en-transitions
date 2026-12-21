import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { startImpersonationInputSchema } from '@tet/domain/users';
import { impersonationErrorConfig } from './impersonation.errors';
import { ImpersonationService } from './impersonation.service';

@Injectable()
export class ImpersonationRouter {
  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    impersonationErrorConfig
  );

  constructor(
    private readonly trpc: TrpcService,
    private readonly impersonationService: ImpersonationService
  ) {}

  router = this.trpc.router({
    start: this.trpc.authedProcedure
      .use(
        this.trpc.rateLimit({
          name: 'impersonation-start',
          limit: 10,
          ttl: 60_000,
        })
      )
      .input(startImpersonationInputSchema)
      .mutation(async ({ input, ctx: { user, clientIp } }) =>
        this.getResultDataOrThrowError(
          await this.impersonationService.start(
            { ...input, clientIp },
            { user }
          )
        )
      ),

    stop: this.trpc.authedProcedure
      .meta({ allowedDuringImpersonation: true })
      .mutation(async ({ ctx: { user } }) =>
        this.getResultDataOrThrowError(
          await this.impersonationService.stop({ user })
        )
      ),
  });
}
