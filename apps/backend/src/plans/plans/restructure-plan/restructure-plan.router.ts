import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { Queue } from 'bullmq';
import { z } from 'zod';
import { ApplyRestructurationService } from './apply-restructuration/apply-restructuration.service';
import { ListRestructurationCandidatesRepository } from './list-restructuration-candidates.repository';
import { planRestructurationStatusValues } from './models/plan-restructuration';
import { PlanRestructurationRepository } from './plan-restructuration.repository';
import {
  PLAN_RESTRUCTURATION_JOB_OPTIONS,
  PLAN_RESTRUCTURATION_QUEUE_NAME,
  PlanRestructurationJobData,
  PROPOSE_RESTRUCTURATION_JOB_NAME,
} from './restructure-plan.queue';
import { restructurePlanErrorConfig } from './restructure-plan.trpc-errors';
import { RevertRestructurationService } from './revert-restructuration/revert-restructuration.service';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const planIdsSchema = z.array(z.number().int()).min(1).max(MAX_LIMIT);
const limitSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .default(DEFAULT_LIMIT);

const enqueueInputSchema = z.object({
  planIds: planIdsSchema.optional(),
  limit: limitSchema,
  autoApply: z.boolean().default(false),
});

const applyInputSchema = z.object({
  planIds: planIdsSchema.optional(),
  limit: limitSchema,
});

/**
 * Lancement manuel des restructurations de plans repris de T&C, réservé au
 * service role : c'est un humain qui décide du lot, jamais un planificateur.
 */
@Injectable()
export class RestructurePlanRouter {
  private readonly logger = new Logger(RestructurePlanRouter.name);

  constructor(
    private readonly trpc: TrpcService,
    private readonly restructurations: PlanRestructurationRepository,
    private readonly candidates: ListRestructurationCandidatesRepository,
    private readonly applyService: ApplyRestructurationService,
    private readonly revertService: RevertRestructurationService,
    @InjectQueue(PLAN_RESTRUCTURATION_QUEUE_NAME)
    private readonly queue: Queue<PlanRestructurationJobData>
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    restructurePlanErrorConfig
  );

  router = this.trpc.router({
    restructurePlan: this.trpc.router({
      enqueue: this.trpc.serviceRoleProcedure
        .input(enqueueInputSchema)
        .mutation(async ({ input }) => {
          const candidates = input.planIds
            ? await this.candidates.listByPlanIds(input.planIds)
            : await this.candidates.listNew(input.limit);

          const enqueued: number[] = [];
          for (const candidate of candidates) {
            // Faux : une ligne existe déjà dans un statut qui ne se rejoue pas.
            if (!(await this.restructurations.enqueue(candidate))) continue;
            // Pas de jobId : il bloquerait la remise en file pendant la rétention.
            await this.queue.add(
              PROPOSE_RESTRUCTURATION_JOB_NAME,
              { planId: candidate.planId, autoApply: input.autoApply },
              PLAN_RESTRUCTURATION_JOB_OPTIONS
            );
            enqueued.push(candidate.planId);
          }

          const skipped = (input.planIds ?? []).filter(
            (planId) => !enqueued.includes(planId)
          );
          return { enqueued, skipped };
        }),

      applyProposed: this.trpc.serviceRoleProcedure
        .input(applyInputSchema)
        .mutation(async ({ input }) => {
          const planIds =
            input.planIds ??
            (await this.restructurations.list({ status: 'proposee' }))
              .map(({ planId }) => planId)
              .sort((a, b) => a - b)
              .slice(0, input.limit);

          const appliquees: number[] = [];
          const ecartees: number[] = [];
          const skipped: number[] = [];
          const echecs: { planId: number; error: string }[] = [];
          // Un plan à la fois, chacun dans sa propre transaction.
          for (const planId of planIds) {
            const result = await this.applyService.apply(planId);
            if (!result.success) {
              if (result.error === 'NOT_PROPOSED') {
                skipped.push(planId);
              } else {
                this.logger.error(
                  `Application en échec, plan ${planId} : ${result.error}`
                );
                echecs.push({ planId, error: result.error });
              }
            } else if (result.data.status === 'appliquee') {
              appliquees.push(planId);
            } else {
              ecartees.push(planId);
            }
          }
          return { appliquees, ecartees, skipped, echecs };
        }),

      revert: this.trpc.serviceRoleProcedure
        .input(z.object({ planId: z.number().int() }))
        .mutation(async ({ input }) =>
          this.getResultDataOrThrowError(
            await this.revertService.revert(input.planId)
          )
        ),

      list: this.trpc.serviceRoleProcedure
        .input(
          z.object({
            status: z.enum(planRestructurationStatusValues).optional(),
          })
        )
        .query(async ({ input }) => {
          const rows = await this.restructurations.list({
            status: input.status,
          });
          return rows.map(({ proposition, avant, ...row }) => row);
        }),
    }),
  });
}
