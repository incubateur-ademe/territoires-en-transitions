import { Injectable } from '@nestjs/common';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import {
  listHistoriqueInputSchema,
  listHistoriqueOutputSchema,
  listHistoriqueUtilisateurInputSchema,
  listHistoriqueUtilisateurOutputSchema,
} from '@tet/domain/referentiels';
import { historiqueErrorConfig } from './historique.errors';
import { ListHistoriqueUtilisateurService } from './list-historique-utilisateur/list-historique-utilisateur.service';
import { ListHistoriqueService } from './list-historique/list-historique.service';

@Injectable()
export class HistoriqueRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly listHistoriqueService: ListHistoriqueService,
    private readonly listHistoriqueUtilisateurService: ListHistoriqueUtilisateurService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    historiqueErrorConfig
  );

  router = this.trpc.router({
    list: this.trpc.authedProcedure
      .input(listHistoriqueInputSchema)
      .output(listHistoriqueOutputSchema)
      .query(async ({ input, ctx: { user } }) => {
        const result = await this.listHistoriqueService.listHistorique(
          input,
          user
        );
        return this.getResultDataOrThrowError(result);
      }),

    listUtilisateurs: this.trpc.authedProcedure
      .input(listHistoriqueUtilisateurInputSchema)
      .output(listHistoriqueUtilisateurOutputSchema)
      .query(async ({ input, ctx: { user } }) => {
        const result =
          await this.listHistoriqueUtilisateurService.listHistoriqueUtilisateur(
            input,
            user
          );
        return this.getResultDataOrThrowError(
          result
        );
      }),
  });
}
