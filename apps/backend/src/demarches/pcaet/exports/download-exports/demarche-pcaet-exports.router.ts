import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { z } from 'zod';
import { BackfillIndicateursDataService } from '../backfill-indicateurs-data/backfill-indicateurs-data.service';
import { demarchePcaetExportsErrorConfig } from './demarche-pcaet-exports.errors';
import { listDemarchePcaetExportsInputSchema } from './demarche-pcaet-exports.input';
import { ListDemarchePcaetExportsService } from './list-demarche-pcaet-exports.service';

/**
 * `demarches.pcaet.exports` : les classeurs proposés pour un dépôt, export figé
 * ou export du jour. Le téléchargement passe par
 * `DownloadDemarchePcaetExportController` : la réponse est un fichier.
 */
@Injectable()
export class DemarchePcaetExportsRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly listService: ListDemarchePcaetExportsService,
    private readonly backfillIndicateursDataService: BackfillIndicateursDataService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    demarchePcaetExportsErrorConfig
  );

  router = this.trpc.router({
    list: this.trpc.authedProcedure
      .input(listDemarchePcaetExportsInputSchema)
      .query(async ({ input, ctx }) => {
        const result = await this.listService.list(input, { user: ctx.user });
        return this.getResultDataOrThrowError(result);
      }),

    // Reprise ponctuelle des indicateurs figés en classeur avant que les
    // données le soient : à retirer une fois exécutée en production. Dry-run
    // par défaut.
    backfillIndicateursData: this.trpc.serviceRoleProcedure
      .input(z.object({ dryRun: z.boolean().default(true) }))
      .mutation(async ({ input: { dryRun } }) => {
        const result = await this.backfillIndicateursDataService.backfill({
          dryRun,
        });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
