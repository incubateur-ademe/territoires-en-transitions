import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { getErrorMessage } from '@tet/domain/utils';
import { TRPCError } from '@trpc/server';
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
  toEnqueuedAt,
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
    private readonly configuration: ConfigurationService,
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
          // Le job appelle le modèle de LLM_PROVIDER : jamais Gemini, payant.
          if (this.configuration.get('LLM_PROVIDER') !== 'albert') {
            throw new TRPCError({
              code: 'PRECONDITION_FAILED',
              message:
                'La restructuration ne se lance qu’avec LLM_PROVIDER=albert',
            });
          }

          const candidates = input.planIds
            ? await this.candidates.listByPlanIds(input.planIds)
            : await this.candidates.listNew(input.limit);

          const enqueued: number[] = [];
          const echecs: { planId: number; error: string }[] = [];
          for (const candidate of candidates) {
            // Null : une ligne existe déjà dans un statut qui ne se rejoue pas.
            const createdAt = await this.restructurations.enqueue(candidate);
            if (createdAt === null) continue;
            try {
              // Pas de jobId : il bloquerait la remise en file pendant la rétention.
              await this.queue.add(
                PROPOSE_RESTRUCTURATION_JOB_NAME,
                {
                  planId: candidate.planId,
                  autoApply: input.autoApply,
                  enqueuedAt: toEnqueuedAt(createdAt),
                },
                PLAN_RESTRUCTURATION_JOB_OPTIONS
              );
              enqueued.push(candidate.planId);
            } catch (error) {
              // Sans job, la ligne resterait en_file une heure sans rien faire.
              const message = getErrorMessage(error) || 'file indisponible';
              this.logger.error(
                `Mise en file en échec, plan ${candidate.planId} : ${message}`
              );
              await this.restructurations.markEchec(
                candidate.planId,
                'erreur_modele',
                `mise en file impossible : ${message}`,
                'en_file'
              );
              echecs.push({ planId: candidate.planId, error: message });
            }
          }

          const skipped = (input.planIds ?? []).filter(
            (planId) =>
              !enqueued.includes(planId) &&
              !echecs.some((echec) => echec.planId === planId)
          );
          return { enqueued, skipped, echecs };
        }),

      applyProposed: this.trpc.serviceRoleProcedure
        .input(applyInputSchema)
        .mutation(async ({ input }) => {
          const planIds =
            input.planIds ??
            (await this.restructurations.listProposedPlanIds(input.limit));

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
        .query(({ input }) =>
          this.restructurations.listSummaries({ status: input.status })
        ),
    }),
  });
}
