import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { getPagePcaetErrorConfig } from './get-page-pcaet.errors';
import {
  getPagePcaetInputSchema,
  getPcaetApplicableInputSchema,
} from './get-page-pcaet.input';
import {
  pagePcaetApplicableSchema,
  pagePcaetDiagnosticSchema,
  pagePcaetEnTeteSchema,
} from './get-page-pcaet.output';
import { GetPagePcaetService } from './get-page-pcaet.service';

export const PAGE_PCAET_RATE_LIMIT = {
  name: 'pcaet-page',
  limit: 60,
  ttl: 60_000,
} as const;

@Injectable()
export class GetPagePcaetRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: GetPagePcaetService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    getPagePcaetErrorConfig
  );

  private readonly rateLimitedProcedure = this.trpc.publicProcedure.use(
    this.trpc.rateLimit(PAGE_PCAET_RATE_LIMIT)
  );

  router = this.trpc.router({
    getPagePcaetEnTete: this.rateLimitedProcedure
      .input(getPagePcaetInputSchema)
      .output(pagePcaetEnTeteSchema)
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getEnTete(input.pcaetId)
        )
      ),

    getPagePcaetDiagnostic: this.rateLimitedProcedure
      .input(getPagePcaetInputSchema)
      .output(pagePcaetDiagnosticSchema)
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getDiagnostic(input.pcaetId)
        )
      ),

    getPcaetApplicable: this.rateLimitedProcedure
      .input(getPcaetApplicableInputSchema)
      .output(pagePcaetApplicableSchema.nullable())
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getApplicable(input.collectiviteCode)
        )
      ),
  });
}
