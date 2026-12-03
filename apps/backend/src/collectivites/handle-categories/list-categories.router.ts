import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { z } from 'zod';
import { listCategoriesErrorConfig } from './list-categories.errors';
import ListCategoriesService from './list-categories.service';

const inputSchema = z.object({
  collectiviteId: z.number(),
  withPredefinedTags: z.boolean().prefault(true),
});

@Injectable()
export class ListCategoriesRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: ListCategoriesService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    listCategoriesErrorConfig
  );

  router = this.trpc.router({
    list: this.trpc.authedProcedure
      .input(inputSchema)
      .query(async ({ ctx, input }) => {
        const { collectiviteId, withPredefinedTags } = input;
        const result = await this.service.listCategories(
          collectiviteId,
          withPredefinedTags,
          ctx.user
        );
        return this.getResultDataOrThrowError(result);
      }),
  });
}
