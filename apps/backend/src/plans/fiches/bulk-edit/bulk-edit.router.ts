import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { bulkEditErrorConfig } from './bulk-edit.errors';
import { bulkEditRequestSchema } from './bulk-edit.input';
import { BulkEditService } from './bulk-edit.service';

@Injectable()
export class BulkEditRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: BulkEditService
  ) {}

  private readonly getResultDataOrThrowError =
    createTrpcErrorHandler(bulkEditErrorConfig);

  router = this.trpc.router({
    bulkEdit: this.trpc.authedProcedure
      .input(bulkEditRequestSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.service.bulkEdit(input, { user: ctx.user });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
