import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { listCollectivitesWithoutOtherAdminInputSchema } from './list-collectivites-without-other-admin.input';
import { ListCollectivitesWithoutOtherAdminService } from './list-collectivites-without-other-admin.service';

@Injectable()
export class ListCollectivitesWithoutOtherAdminRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: ListCollectivitesWithoutOtherAdminService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler();

  router = this.trpc.router({
    listCollectivitesWithoutOtherAdmin: this.trpc.authedProcedure
      .input(listCollectivitesWithoutOtherAdminInputSchema)
      .query(async ({ input, ctx: { user } }) => {
        const result = await this.service.listCollectivitesWithoutOtherAdmin(
          input,
          { user }
        );
        return this.getResultDataOrThrowError(result);
      }),
  });
}
