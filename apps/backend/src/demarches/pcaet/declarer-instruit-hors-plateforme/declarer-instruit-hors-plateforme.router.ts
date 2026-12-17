import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { demarchePcaetTransitionInputSchema } from '../shared/demarche-pcaet-transition.input';
import { declarerInstruitHorsPlateformeErrorConfig } from './declarer-instruit-hors-plateforme.errors';
import { DeclarerInstruitHorsPlateformeService } from './declarer-instruit-hors-plateforme.service';

@Injectable()
export class DeclarerInstruitHorsPlateformeRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly declarerService: DeclarerInstruitHorsPlateformeService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    declarerInstruitHorsPlateformeErrorConfig
  );

  router = this.trpc.router({
    /** Réservé au super admin par le guard `estSuperAdmin`. */
    declarerInstruitHorsPlateforme: this.trpc.authedProcedure
      .input(demarchePcaetTransitionInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.declarerService.declarer(input, {
          user: ctx.user,
        });
        return this.getResultDataOrThrowError(result);
      }),

    /** Réservé au super admin par le guard `estSuperAdmin`. */
    remettreEnElaboration: this.trpc.authedProcedure
      .input(demarchePcaetTransitionInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.declarerService.remettreEnElaboration(input, {
          user: ctx.user,
        });
        return this.getResultDataOrThrowError(result);
      }),
  });
}
