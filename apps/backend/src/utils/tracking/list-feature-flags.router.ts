import { Injectable } from '@nestjs/common';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_EXPERIMENTS,
  type FeatureFlagKey,
} from '@tet/domain/utils';
import z from 'zod';
import { TrackingService } from './tracking.service';

const listFeatureFlagsInputSchema = z.object({
  collectiviteId: z.number().int().positive().optional(),
});

const LECTURE_EXPERIMENT = 'plan-suivi-indicateurs-objectifs-lecture';

const listFeatureFlagsOutputSchema = z.object({
  ...(Object.fromEntries(
    FEATURE_FLAGS.map((key) => [key, z.boolean()])
  ) as Record<FeatureFlagKey, z.ZodBoolean>),
  [LECTURE_EXPERIMENT]: z
    .enum(FEATURE_FLAG_EXPERIMENTS[LECTURE_EXPERIMENT])
    .nullable(),
});

@Injectable()
export class ListFeatureFlagsRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly trackingService: TrackingService
  ) {}

  router = this.trpc.router({
    /**
     * Flags de l'application pour l'utilisateur, et pour la collectivité
     * consultée si elle est donnée (groupe PostHog `collectivite`).
     *
     * Pas de contrôle d'appartenance à la collectivité : ses pages se
     * consultent aussi en visite, et la réponse ne contient que des
     * booléens d'activation et des noms de variantes.
     */
    list: this.trpc.authedProcedure
      .input(listFeatureFlagsInputSchema)
      .output(listFeatureFlagsOutputSchema)
      .query(({ input, ctx: { user } }) =>
        this.trackingService.listFeatureFlags(input, { user })
      ),
  });
}
