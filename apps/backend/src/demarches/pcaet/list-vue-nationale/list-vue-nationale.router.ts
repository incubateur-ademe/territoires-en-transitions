import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { listVueNationaleOutputSchema } from './list-vue-nationale.output';
import { ListVueNationaleService } from './list-vue-nationale.service';

export const VUE_NATIONALE_RATE_LIMIT = {
  name: 'pcaet-vue-nationale',
  limit: 30,
  ttl: 60_000,
} as const;

@Injectable()
export class ListVueNationaleRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly listVueNationaleService: ListVueNationaleService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler();

  router = this.trpc.router({
    listVueNationale: this.trpc.publicProcedure
      .use(this.trpc.rateLimit(VUE_NATIONALE_RATE_LIMIT))
      .output(listVueNationaleOutputSchema)
      .query(async () => {
        const result = await this.listVueNationaleService.list();
        return this.getResultDataOrThrowError(result);
      }),
  });
}
