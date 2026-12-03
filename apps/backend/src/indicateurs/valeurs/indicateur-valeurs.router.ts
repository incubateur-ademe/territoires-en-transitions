import { Injectable } from '@nestjs/common';
import { collectiviteIdInputSchemaPartial } from '@tet/backend/collectivites/collectivite-id.input';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { ResourceType } from '@tet/domain/users';
import IndicateurValeursService from './manage-indicateur-valeurs/manage-indicateur-valeurs.service';
import { deleteValeurIndicateurSchema } from './manage-indicateur-valeurs/delete-valeur-indicateur.request';
import { deleteValeursPeriodeSchema } from './manage-indicateur-valeurs/delete-valeurs-periode.request';
import { getIndicateurTotalsErrorConfig } from './get-indicateur-totals/get-indicateur-totals.errors';
import { getIndicateurTotalsInputSchema } from './get-indicateur-totals/get-indicateur-totals.input';
import { GetIndicateurTotalsService } from './get-indicateur-totals/get-indicateur-totals.service';
import { getMoyenneCollectivitesRequestSchema } from './get-moyenne-indicateur-valeurs/get-moyenne-collectivites.request';
import { getMoyennesCollectivitesRequestSchema } from './get-moyenne-indicateur-valeurs/get-moyennes-collectivites.request';
import { getValeursReferenceRequestSchema } from './get-valeurs-reference/get-valeurs-reference.request';
import { listIndicateurValeursInputSchema } from './list-indicateur-valeurs/list-indicateur-valeurs.input';
import { upsertValeurIndicateurSchema } from './write-indicateur-valeurs/upsert-valeur-indicateur.request';
import ValeursMoyenneService from './get-moyenne-indicateur-valeurs/valeurs-moyenne.service';
import ValeursReferenceService from './get-valeurs-reference/valeurs-reference.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { indicateurValeursErrorConfig } from './indicateur-valeurs.errors';
import { upsertGridValeursInputSchema } from './upsert-grid-valeurs.input';
import { upsertGridValeursErrorConfig } from './upsert-grid-valeurs.errors';
import { UpsertGridValeursService } from './upsert-grid-valeurs.service';
import { readValeursErrorConfig } from './read-valeurs.errors';

@Injectable()
export class IndicateurValeursRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly permissionService: PermissionService,
    private readonly service: IndicateurValeursService,
    private readonly upsertGridValeursService: UpsertGridValeursService,
    private readonly valeursMoyenne: ValeursMoyenneService,
    private readonly valeursReference: ValeursReferenceService,
    private readonly getIndicateurTotalsService: GetIndicateurTotalsService
  ) {}

  private readonly getUpsertGridValeursResultOrThrow = createTrpcErrorHandler(
    upsertGridValeursErrorConfig
  );
  private readonly getIndicateurTotalsResultOrThrow = createTrpcErrorHandler(
    getIndicateurTotalsErrorConfig
  );
  private readonly getIndicateurValeursResultOrThrow = createTrpcErrorHandler(
    indicateurValeursErrorConfig
  );
  private readonly getReadValeursResultOrThrow = createTrpcErrorHandler(
    readValeursErrorConfig
  );

  router = this.trpc.router({
    totals: this.trpc.authedProcedure
      .input(getIndicateurTotalsInputSchema)
      .query(async ({ ctx, input }) => {
        const result =
          await this.getIndicateurTotalsService.getIndicateurTotals(input, {
            user: ctx.user,
          });
        return this.getIndicateurTotalsResultOrThrow(result);
      }),
    list: this.trpc.authedOrServiceRoleProcedure
      .input(listIndicateurValeursInputSchema)
      .query(async ({ ctx, input }) => {
        const result = await this.service.listIndicateurValeurs(input, {
          user: ctx.user,
        });
        return this.getIndicateurValeursResultOrThrow(result);
      }),
    upsert: this.trpc.authedProcedure
      .input(upsertValeurIndicateurSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.service.upsertValeur(input, ctx.user);
        return this.getIndicateurValeursResultOrThrow(result);
      }),
    upsertMany: this.trpc.authedProcedure
      .input(upsertGridValeursInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.upsertGridValeursService.upsertGridValeurs(
          input,
          { user: ctx.user }
        );
        return this.getUpsertGridValeursResultOrThrow(result);
      }),
    delete: this.trpc.authedProcedure
      .input(deleteValeurIndicateurSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.service.deleteValeurIndicateur(
          input,
          ctx.user
        );
        return this.getIndicateurValeursResultOrThrow(result);
      }),
    deletePeriode: this.trpc.authedProcedure
      .input(deleteValeursPeriodeSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.service.deleteValeursPeriode(input, ctx.user);
        return this.getIndicateurValeursResultOrThrow(result);
      }),
    average: this.trpc.authedProcedure
      .input(getMoyenneCollectivitesRequestSchema)
      .query(async ({ ctx, input }) => {
        const result = await this.valeursMoyenne.getMoyenneCollectivites(
          input,
          ctx.user
        );
        return this.getReadValeursResultOrThrow(result);
      }),
    averages: this.trpc.authedProcedure
      .input(getMoyennesCollectivitesRequestSchema)
      .query(async ({ ctx, input }) => {
        const result = await this.valeursMoyenne.getMoyennesCollectivites(
          input,
          ctx.user
        );
        return this.getReadValeursResultOrThrow(result);
      }),
    reference: this.trpc.authedProcedure
      .input(getValeursReferenceRequestSchema)
      .query(async ({ ctx, input }) => {
        // Vérifie les droits
        await this.permissionService.assertAllowed(
          ctx.user,
          'indicateurs.valeurs.read',
          ResourceType.COLLECTIVITE,
          { collectiviteId: input.collectiviteId }
        );

        const result = await this.valeursReference.getValeursReference(input);
        return this.getReadValeursResultOrThrow(result);
      }),
    recompute: this.trpc.serviceRoleProcedure
      .input(collectiviteIdInputSchemaPartial)
      .mutation(async ({ ctx, input }) => {
        const result =
          await this.service.recomputeAllCalculatedIndicateurValeurs(
            input.collectiviteId,
            ctx.user
          );
        return this.getIndicateurValeursResultOrThrow(result);
      }),
  });
}
