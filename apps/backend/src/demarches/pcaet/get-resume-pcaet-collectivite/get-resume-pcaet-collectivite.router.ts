import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { getResumePcaetCollectiviteInputSchema } from './get-resume-pcaet-collectivite.input';
import { resumePcaetCollectiviteSchema } from './get-resume-pcaet-collectivite.output';
import { GetResumePcaetCollectiviteService } from './get-resume-pcaet-collectivite.service';

export const RESUME_PCAET_COLLECTIVITE_RATE_LIMIT = {
  name: 'pcaet-fiche-collectivite',
  limit: 60,
  ttl: 60_000,
} as const;

@Injectable()
export class GetResumePcaetCollectiviteRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: GetResumePcaetCollectiviteService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler();

  router = this.trpc.router({
    getResumePcaetCollectivite: this.trpc.publicProcedure
      .use(this.trpc.rateLimit(RESUME_PCAET_COLLECTIVITE_RATE_LIMIT))
      .input(getResumePcaetCollectiviteInputSchema)
      .output(resumePcaetCollectiviteSchema.nullable())
      .query(async ({ input }) =>
        this.getResultDataOrThrowError(
          await this.service.getResume(input.collectiviteCode)
        )
      ),
  });
}
