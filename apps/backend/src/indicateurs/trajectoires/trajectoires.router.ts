import { Injectable } from '@nestjs/common';
import { collectiviteIdInputSchemaCoerce } from '@tet/backend/collectivites/collectivite-id.input';
import { TrajectoireLeviersRouter } from '@tet/backend/indicateurs/trajectoire-leviers/trajectoire-leviers.router';
import {
  calculTrajectoireRequestSchema,
  CalculTrajectoireReset,
} from '@tet/backend/indicateurs/trajectoires/calcul-trajectoire.request';
import TrajectoiresDataService from '@tet/backend/indicateurs/trajectoires/trajectoires-data.service';
import { verificationTrajectoireRequestSchema } from '@tet/backend/indicateurs/trajectoires/verification-trajectoire.request';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import {
  calculTrajectoireErrorConfig,
  rethrowHttpExceptionCause,
} from './calcul-trajectoire.errors';
import { TrajectoireSnbc3Router } from './snbc3/trajectoire-snbc3.router';
import TrajectoiresSpreadsheetService from './trajectoires-spreadsheet.service';
import { z } from 'zod';

const computeTrajectoireInputSchema = collectiviteIdInputSchemaCoerce.extend({
  forceUtilisationDonneesCollectivite: z.boolean().default(true),
});

@Injectable()
export class TrajectoiresRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly trajectoiresSpreadsheetService: TrajectoiresSpreadsheetService,
    private readonly trajectoiresDataService: TrajectoiresDataService,
    private readonly trajectoireLeviersRouter: TrajectoireLeviersRouter,
    private readonly trajectoireSnbc3Router: TrajectoireSnbc3Router
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    calculTrajectoireErrorConfig
  );

  router = this.trpc.router({
    leviers: this.trajectoireLeviersRouter.router,

    snbc3: this.trajectoireSnbc3Router.router,

    snbc: this.trpc.router({
      // Query = GET, envoyée avec le cookie de session sur une simple
      // navigation : sans `mode`, elle ne peut que lire ou faire le premier
      // calcul, jamais écraser une trajectoire existante (CSRF).
      getOrCompute: this.trpc.authedOrServiceRoleProcedure
        .input(calculTrajectoireRequestSchema.omit({ mode: true }))
        .query(async ({ input, ctx }) => {
          return this.getResultDataOrThrowError(
            rethrowHttpExceptionCause(
              await this.trajectoiresSpreadsheetService.calculeTrajectoireSnbc(
                input,
                ctx.user
              )
            )
          );
        }),

      compute: this.trpc.authedOrServiceRoleProcedure
        .input(computeTrajectoireInputSchema)
        .mutation(async ({ input, ctx }) => {
          return this.getResultDataOrThrowError(
            rethrowHttpExceptionCause(
              await this.trajectoiresSpreadsheetService.calculeTrajectoireSnbc(
                {
                  collectiviteId: input.collectiviteId,
                  mode: CalculTrajectoireReset.MAJ_SPREADSHEET_EXISTANT,
                  forceUtilisationDonneesCollectivite:
                    input.forceUtilisationDonneesCollectivite,
                },
                ctx.user
              )
            )
          );
        }),

      checkStatus: this.trpc.authedOrServiceRoleProcedure
        .input(verificationTrajectoireRequestSchema)
        .query(({ input, ctx }) => {
          return this.trajectoiresDataService.verificationDonneesSnbc({
            request: input,
            tokenInfo: ctx.user,
            epci: undefined,
            doNotThrowIfUnauthorized: true,
          });
        }),
      delete: this.trpc.authedOrServiceRoleProcedure
        .input(collectiviteIdInputSchemaCoerce)
        .mutation(({ input, ctx }) => {
          return this.trajectoiresDataService.deleteTrajectoireSnbc(
            input.collectiviteId,
            undefined,
            ctx.user
          );
        }),
    }),
  });
}
