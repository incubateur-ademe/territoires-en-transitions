import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { PAGE_PCAET_RATE_LIMIT } from '../get-page-pcaet/get-page-pcaet.router';
import { getPagePcaetDocumentsErrorConfig } from './get-page-pcaet-documents.errors';
import {
  getPagePcaetDocumentsInputSchema,
  getPagePcaetDocumentUrlInputSchema,
} from './get-page-pcaet-documents.input';
import {
  pagePcaetDocumentsSchema,
  pagePcaetDocumentUrlSchema,
} from './get-page-pcaet-documents.output';
import { GetPagePcaetDocumentsService } from './get-page-pcaet-documents.service';

@Injectable()
export class GetPagePcaetDocumentsRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: GetPagePcaetDocumentsService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    getPagePcaetDocumentsErrorConfig
  );

  private readonly rateLimitedProcedure = this.trpc.publicProcedure.use(
    this.trpc.rateLimit(PAGE_PCAET_RATE_LIMIT)
  );

  router = this.trpc.router({
    getPagePcaetDocuments: this.rateLimitedProcedure
      .input(getPagePcaetDocumentsInputSchema)
      .output(pagePcaetDocumentsSchema)
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getDocuments(input.pcaetId)
        )
      ),

    getPagePcaetDocumentUrl: this.rateLimitedProcedure
      .input(getPagePcaetDocumentUrlInputSchema)
      .output(pagePcaetDocumentUrlSchema)
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(await this.service.getDocumentUrl(input))
      ),
  });
}
