import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { getPagePcaetErrorConfig } from '../get-page-pcaet/get-page-pcaet.errors';
import { getPagePcaetInputSchema } from '../get-page-pcaet/get-page-pcaet.input';
import { PAGE_PCAET_RATE_LIMIT } from '../get-page-pcaet/get-page-pcaet.router';
import { pagePcaetProgrammeSchema } from './get-page-pcaet-programme.output';
import { GetPagePcaetProgrammeService } from './get-page-pcaet-programme.service';

@Injectable()
export class GetPagePcaetProgrammeRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: GetPagePcaetProgrammeService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    getPagePcaetErrorConfig
  );

  router = this.trpc.router({
    getPagePcaetProgramme: this.trpc.publicProcedure
      .use(this.trpc.rateLimit(PAGE_PCAET_RATE_LIMIT))
      .input(getPagePcaetInputSchema)
      .output(pagePcaetProgrammeSchema)
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getProgramme(input.pcaetId)
        )
      ),
  });
}
