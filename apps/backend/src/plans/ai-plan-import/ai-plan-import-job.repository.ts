import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, success, type Result } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { DocumentHash } from '@tet/domain/collectivites';
import { PlanStatusEnum } from '@tet/domain/plans';
import { isUniqueViolation } from '@tet/backend/utils/nest/errors.utils';
import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import {
  AiPlanImportProfile,
  AiPlanImportProfileEnum,
  resolveImportProfile,
} from './models/import-profile';
import { StoredImportCheckpoint } from './models/import-checkpoint';
import { ValidateImportProfileService } from './validate-import-profile/validate-import-profile.service';
import { ImportReport, importReportSchema } from './models/import-report';
import { ImportJobStats } from './models/import-job-stats';
import { PlanDraft } from './models/plan-draft';
import {
  answersEveryDoubt,
  type ImportChoice,
  type ImportDoubt,
  type ImportQuestion,
  readImportQuestion,
} from './models/import-question';
import { z } from 'zod';
import {
  AbandonedAiImport,
  AiPlanImportJob,
  aiPlanImportJobInFlightStatuses,
  aiPlanImportJobProcessingStatuses,
  ImportContentCounts,
  AiPlanImportJobOptions,
  AiPlanImportJobStatus,
  AiPlanImportJobStatusEnum,
  AiPlanImportJobStatusView,
  PreviousAiImport,
  importRetryDefaultsSchema,
} from './models/ai-plan-import-job';
import { aiPlanImportJobTable } from './models/ai-plan-import-job.table';
import {
  AI_PLAN_IMPORT_CHECKPOINT_RETENTION_DAYS,
  AI_PLAN_IMPORT_MAX_IN_FLIGHT_JOBS_PER_USER,
  AI_PLAN_IMPORT_MAX_JOBS_PER_COLLECTIVITE_PER_DAY,
} from './ai-plan-import.constants';
import {
  AiPlanImportErrorEnum,
  aiPlanImportJobErrorMessages,
  type AiPlanImportError,
} from './ai-plan-import.errors';
import { initialStepStates, StepStates } from './pipeline/run-import-pipeline';

export type CreateJobInput = {
  collectiviteId: number;
  createdBy: string;
  sourcePath: string;
  fichierId: number;
  options: AiPlanImportJobOptions;
  initialStepStates?: StepStates;
};

/** Le fichier importé, désigné par sa ligne de bibliothèque ou son hash. */
export type ImportedFichierRef =
  | { collectiviteId: number; fichierId: number }
  | { collectiviteId: number; hash: DocumentHash };

class CreatePlanAbortedError<E> extends Error {
  constructor(readonly result: Result<never, E>) {
    super('Création du plan du job annulée');
  }
}

// Les lectures usuelles excluent le checkpoint, qui contient le document.
const { checkpoint: _checkpoint, ...jobColumns } =
  getTableColumns(aiPlanImportJobTable);

/**
 * Préfiltre SQL : le profil et le contenu du checkpoint sont aussi validés
 * avant d'annoncer ou d'effectuer une reprise. Un document à corriger
 * nécessite un nouveau dépôt, y compris pour les échecs déjà enregistrés.
 */
const isResumable = sql<boolean>`
  ${aiPlanImportJobTable.status} = ${AiPlanImportJobStatusEnum.FAILED}
  AND ${aiPlanImportJobTable.checkpoint} IS NOT NULL
  AND ${aiPlanImportJobTable.modifiedAt} > now() - make_interval(days => ${AI_PLAN_IMPORT_CHECKPOINT_RETENTION_DAYS})
  AND (${aiPlanImportJobTable.draft} -> 'report' -> 'issues' @> '[{"kind":"document-error"}]'::jsonb) IS NOT TRUE
`;

const statusViewProjection = {
  id: aiPlanImportJobTable.id,
  collectiviteId: aiPlanImportJobTable.collectiviteId,
  planName: sql<string | null>`${aiPlanImportJobTable.options} ->> 'planName'`,
  createdAt: aiPlanImportJobTable.createdAt,
  finishedAt: aiPlanImportJobTable.finishedAt,
  options: aiPlanImportJobTable.options,
  // Vérification interne des reprises ; le document ne sort jamais du repository.
  checkpoint: sql<unknown>`CASE WHEN ${isResumable} THEN ${aiPlanImportJobTable.checkpoint} ELSE NULL END`,
  status: aiPlanImportJobTable.status,
  stepStates: aiPlanImportJobTable.stepStates,
  error: aiPlanImportJobTable.error,
  createdPlanId: aiPlanImportJobTable.createdPlanId,
  qualitativeReview: sql<
    string | null
  >`${aiPlanImportJobTable.draft} ->> 'qualitativeReview'`,
  report: sql<unknown>`${aiPlanImportJobTable.draft} -> 'report'`,
  resumable: sql<boolean>`coalesce(${isResumable}, false)`,
  withSecteurs: sql<boolean>`coalesce((${aiPlanImportJobTable.options} ->> 'withSecteurs')::boolean, false)`,
  withSousActions: sql<boolean>`coalesce((${aiPlanImportJobTable.options} ->> 'withSousActions')::boolean, true)`,
  question: sql<unknown>`${aiPlanImportJobTable.question}`,
  content: sql<unknown>`${aiPlanImportJobTable.stats} -> 'content'`,
};

const contentCountsSchema = z.object({
  axes: z.number().int().nonnegative(),
  sousAxes: z.number().int().nonnegative(),
  actions: z.number().int().nonnegative(),
  sousActions: z.number().int().nonnegative(),
});

const isAwaitingAnswer = eq(
  aiPlanImportJobTable.status,
  AiPlanImportJobStatusEnum.AWAITING_ANSWER
);

const isOverdue = lt(
  aiPlanImportJobTable.modifiedAt,
  sql`now() - make_interval(days => ${AI_PLAN_IMPORT_CHECKPOINT_RETENTION_DAYS})`
);

type StoredStatusView = Omit<
  AiPlanImportJobStatusView,
  'profile' | 'report' | 'question' | 'content'
> & {
  options: AiPlanImportJobOptions;
  checkpoint: unknown;
  report: unknown;
  question: unknown;
  content: unknown;
};

export type ListRecentAiImportsInput = {
  collectiviteId: number;
  planId?: number;
  limit: number;
  cursor?: string;
};

export type ListRecentAiImportsResult = {
  items: AiPlanImportJobStatusView[];
  nextCursor: string | null;
};

@Injectable()
export class AiPlanImportJobRepository {
  private readonly db = this.database.db;
  private readonly logger = new Logger(AiPlanImportJobRepository.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly profiles: ValidateImportProfileService
  ) {}

  isSupportedImport(options: AiPlanImportJobOptions): boolean {
    return this.profiles.isSupportedImport(options);
  }

  private toStatusView({
    options,
    checkpoint,
    report,
    question,
    content,
    ...view
  }: StoredStatusView): AiPlanImportJobStatusView {
    const parsedReport = importReportSchema.safeParse(report);
    const retryDefaults = importRetryDefaultsSchema.safeParse(options);
    const parsedContent = contentCountsSchema.safeParse(content);
    return {
      ...view,
      question: readImportQuestion(question),
      content: parsedContent.success
        ? (parsedContent.data satisfies ImportContentCounts)
        : null,
      profile: resolveImportProfile(options.profile),
      report: parsedReport.success ? parsedReport.data : undefined,
      retryDefaults: retryDefaults.success ? retryDefaults.data : null,
      resumable:
        view.resumable &&
        this.profiles.parseCheckpoint(checkpoint, options).success,
    };
  }

  /**
   * Crée le job si l'utilisateur n'a aucun autre import en cours (sauf
   * `limitUserInFlight: false`), si la collectivité reste sous son quota sur
   * 24 heures glissantes (sauf `limitDailyImports: false`) et si elle n'a pas
   * déjà un import en cours.
   */
  async createWithinQuotas<E>(
    input: CreateJobInput,
    {
      limitUserInFlight,
      limitDailyImports,
      createPlan,
    }: {
      limitUserInFlight: boolean;
      limitDailyImports: boolean;
      /** Crée le plan vide du job, dans la même transaction. */
      createPlan?: (tx: Transaction) => Promise<Result<number, E>>;
    }
  ): Promise<Result<AiPlanImportJob, AiPlanImportError | E>> {
    try {
      return await this.db.transaction(async (tx) => {
        if (limitUserInFlight) {
          // Sans ce verrou, deux lancements simultanés du même utilisateur sur
          // deux collectivités passeraient chacun le comptage. Le quota
          // journalier n'en a pas besoin : l'index in-flight n'admet qu'un
          // lancement à la fois par collectivité.
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext('ai_plan_import_job'), hashtext(${input.createdBy}))`
          );

          const [userInFlight] = await tx
            .select({ value: count() })
            .from(aiPlanImportJobTable)
            .where(
              and(
                eq(aiPlanImportJobTable.createdBy, input.createdBy),
                inArray(
                  aiPlanImportJobTable.status,
                  aiPlanImportJobInFlightStatuses
                )
              )
            );
          if (
            userInFlight.value >= AI_PLAN_IMPORT_MAX_IN_FLIGHT_JOBS_PER_USER
          ) {
            return failure(AiPlanImportErrorEnum.USER_IN_FLIGHT_JOB_EXISTS);
          }
        }

        if (limitDailyImports) {
          const [lastDay] = await tx
            .select({ value: count() })
            .from(aiPlanImportJobTable)
            .where(
              and(
                eq(aiPlanImportJobTable.collectiviteId, input.collectiviteId),
                gt(
                  aiPlanImportJobTable.createdAt,
                  sql`now() - interval '24 hours'`
                )
              )
            );
          if (
            lastDay.value >= AI_PLAN_IMPORT_MAX_JOBS_PER_COLLECTIVITE_PER_DAY
          ) {
            return failure(AiPlanImportErrorEnum.DAILY_QUOTA_EXCEEDED);
          }
        }

        const [created] = await tx
          .insert(aiPlanImportJobTable)
          .values({
            collectiviteId: input.collectiviteId,
            createdBy: input.createdBy,
            sourcePath: input.sourcePath,
            fichierId: input.fichierId,
            options: input.options,
            status: AiPlanImportJobStatusEnum.PENDING,
            stepStates: input.initialStepStates ?? initialStepStates(),
          })
          .onConflictDoNothing()
          .returning(jobColumns);

        if (!created) {
          return failure(AiPlanImportErrorEnum.IN_FLIGHT_JOB_EXISTS);
        }

        if (!createPlan) return success(created);

        const plan = await createPlan(tx);
        if (!plan.success) {
          // Lever annule l'insertion du job : renvoyer un échec la validerait.
          throw new CreatePlanAbortedError(plan);
        }

        const [withPlan] = await tx
          .update(aiPlanImportJobTable)
          .set({ createdPlanId: plan.data })
          .where(eq(aiPlanImportJobTable.id, created.id))
          .returning(jobColumns);
        return success(withPlan);
      });
    } catch (error) {
      if (error instanceof CreatePlanAbortedError) {
        return error.result as Result<never, E>;
      }
      this.logger.error(`Création du job d'import: ${getErrorMessage(error)}`);
      return failure(AiPlanImportErrorEnum.CREATE_JOB_ERROR, toError(error));
    }
  }

  /**
   * Plan le plus récent, encore présent et non en échec, issu d'un import du
   * même fichier dans la même collectivité.
   */
  async findPreviousImport(
    ref: ImportedFichierRef
  ): Promise<Result<PreviousAiImport | null, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select({
          planId: axeTable.id,
          planNom: axeTable.nom,
          planStatus: axeTable.status,
          importedAt: aiPlanImportJobTable.createdAt,
        })
        .from(aiPlanImportJobTable)
        .innerJoin(
          bibliothequeFichierTable,
          eq(bibliothequeFichierTable.id, aiPlanImportJobTable.fichierId)
        )
        .innerJoin(
          axeTable,
          eq(axeTable.id, aiPlanImportJobTable.createdPlanId)
        )
        .where(
          and(
            eq(aiPlanImportJobTable.collectiviteId, ref.collectiviteId),
            eq(bibliothequeFichierTable.collectiviteId, ref.collectiviteId),
            'fichierId' in ref
              ? eq(bibliothequeFichierTable.id, ref.fichierId)
              : eq(bibliothequeFichierTable.hash, ref.hash),
            ne(axeTable.status, PlanStatusEnum.FAILED)
          )
        )
        .orderBy(desc(aiPlanImportJobTable.createdAt))
        .limit(1);

      return success(row ?? null);
    } catch (error) {
      this.logger.error(
        `Recherche d'un import antérieur pour la collectivité ${
          ref.collectiviteId
        }: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  /**
   * Le dernier import du même fichier dans la collectivité, quand l'IA l'a
   * abandonné : relancer le même document referait le même abandon.
   */
  async findLastAbandonedImport(
    ref: ImportedFichierRef
  ): Promise<Result<AbandonedAiImport | null, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select({
          jobId: aiPlanImportJobTable.id,
          status: aiPlanImportJobTable.status,
          importedAt: aiPlanImportJobTable.createdAt,
          report: sql<unknown>`${aiPlanImportJobTable.draft} -> 'report'`,
        })
        .from(aiPlanImportJobTable)
        .innerJoin(
          bibliothequeFichierTable,
          eq(bibliothequeFichierTable.id, aiPlanImportJobTable.fichierId)
        )
        .where(
          and(
            eq(aiPlanImportJobTable.collectiviteId, ref.collectiviteId),
            eq(bibliothequeFichierTable.collectiviteId, ref.collectiviteId),
            'fichierId' in ref
              ? eq(bibliothequeFichierTable.id, ref.fichierId)
              : eq(bibliothequeFichierTable.hash, ref.hash)
          )
        )
        .orderBy(desc(aiPlanImportJobTable.createdAt))
        .limit(1);

      if (row?.status !== AiPlanImportJobStatusEnum.FAILED) {
        return success(null);
      }
      const report = importReportSchema.safeParse(row.report);
      const abandon = report.success ? report.data.abandon : undefined;
      return success(
        abandon
          ? { jobId: row.jobId, importedAt: row.importedAt, abandon }
          : null
      );
    } catch (error) {
      this.logger.error(
        `Recherche d'un import abandonné pour la collectivité ${
          ref.collectiviteId
        }: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  async getById(
    id: string
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select(jobColumns)
        .from(aiPlanImportJobTable)
        .where(eq(aiPlanImportJobTable.id, id))
        .limit(1);

      if (!row) {
        return failure(AiPlanImportErrorEnum.JOB_NOT_FOUND);
      }

      return success(row);
    } catch (error) {
      this.logger.error(
        `Lecture du job d'import ${id}: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  async getStatusView(
    id: string
  ): Promise<Result<AiPlanImportJobStatusView, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select(statusViewProjection)
        .from(aiPlanImportJobTable)
        .where(eq(aiPlanImportJobTable.id, id))
        .limit(1);

      if (!row) {
        return failure(AiPlanImportErrorEnum.JOB_NOT_FOUND);
      }

      return success(this.toStatusView(row));
    } catch (error) {
      this.logger.error(
        `Lecture du statut du job ${id}: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  async findInFlightByCollectivite(
    collectiviteId: number
  ): Promise<Result<AiPlanImportJobStatusView | null, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select(statusViewProjection)
        .from(aiPlanImportJobTable)
        .where(
          and(
            eq(aiPlanImportJobTable.collectiviteId, collectiviteId),
            inArray(
              aiPlanImportJobTable.status,
              aiPlanImportJobInFlightStatuses
            )
          )
        )
        .orderBy(desc(aiPlanImportJobTable.createdAt))
        .limit(1);

      return success(row ? this.toStatusView(row) : null);
    } catch (error) {
      this.logger.error(
        `Reading in-flight job for collectivité ${collectiviteId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  async listRecentByCollectivite({
    collectiviteId,
    planId,
    limit,
    cursor,
  }: ListRecentAiImportsInput): Promise<
    Result<ListRecentAiImportsResult, AiPlanImportError>
  > {
    try {
      const scope = and(
        eq(aiPlanImportJobTable.collectiviteId, collectiviteId),
        planId !== undefined
          ? eq(aiPlanImportJobTable.createdPlanId, planId)
          : undefined
      );
      let cursorCreatedAt: string | undefined;
      if (cursor !== undefined) {
        const [cursorJob] = await this.db
          .select({ createdAt: aiPlanImportJobTable.createdAt })
          .from(aiPlanImportJobTable)
          .where(and(eq(aiPlanImportJobTable.id, cursor), scope))
          .limit(1);
        if (!cursorJob) return failure(AiPlanImportErrorEnum.JOB_NOT_FOUND);
        cursorCreatedAt = cursorJob.createdAt;
      }

      const rows = await this.db
        .select(statusViewProjection)
        .from(aiPlanImportJobTable)
        .where(
          and(
            scope,
            cursor !== undefined && cursorCreatedAt !== undefined
              ? or(
                  lt(aiPlanImportJobTable.createdAt, cursorCreatedAt),
                  and(
                    eq(aiPlanImportJobTable.createdAt, cursorCreatedAt),
                    lt(aiPlanImportJobTable.id, cursor)
                  )
                )
              : undefined
          )
        )
        .orderBy(
          desc(aiPlanImportJobTable.createdAt),
          desc(aiPlanImportJobTable.id)
        )
        .limit(limit + 1);

      const items = rows.slice(0, limit).map((row) => this.toStatusView(row));
      return success({
        items,
        nextCursor: rows.length > limit ? items[items.length - 1].id : null,
      });
    } catch (error) {
      this.logger.error(
        `Lecture des imports de la collectivité ${collectiviteId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  async countInFlight(): Promise<Result<number, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select({ value: count() })
        .from(aiPlanImportJobTable)
        .where(
          inArray(
            aiPlanImportJobTable.status,
            aiPlanImportJobProcessingStatuses
          )
        );
      return success(row.value);
    } catch (error) {
      this.logger.error(
        `Comptage des jobs en cours: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  /**
   * Depuis `running` aussi : BullMQ redistribue le job d'un processus arrêté
   * en cours de route. Le passage augmente alors, et l'exécution qu'il
   * remplace, si elle tourne encore, n'écrit plus rien (cf. `attempt`).
   */
  async transitionToRunning(
    id: string
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    return this.updateAndReturn({
      id,
      patch: {
        status: AiPlanImportJobStatusEnum.RUNNING,
        error: null,
        startedAt: sql`coalesce(${aiPlanImportJobTable.startedAt}, now())`,
        attempt: sql`${aiPlanImportJobTable.attempt} + CASE WHEN ${aiPlanImportJobTable.status} = ${AiPlanImportJobStatusEnum.RUNNING} THEN 1 ELSE 0 END`,
        modifiedAt: new Date().toISOString(),
      },
      allowedFromStatuses: aiPlanImportJobProcessingStatuses,
    });
  }

  /**
   * La lecture est faite et le document laisse des doutes : le passage
   * s'arrête là, le point de reprise attend la réponse à tous.
   */
  async pauseForQuestion(input: {
    id: string;
    attempt: number;
    doubts: ImportDoubt[];
    stats?: ImportJobStats;
    stepStates: StepStates;
  }): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    return this.updateAndReturn({
      id: input.id,
      attempt: input.attempt,
      patch: {
        status: AiPlanImportJobStatusEnum.AWAITING_ANSWER,
        ...(input.stats ? { stats: input.stats } : {}),
        question: {
          doubts: input.doubts,
          answer: null,
        } satisfies ImportQuestion,
        stepStates: input.stepStates,
        modifiedAt: new Date().toISOString(),
      },
      allowedFromStatuses: [AiPlanImportJobStatusEnum.RUNNING],
    });
  }

  /**
   * Enregistre la réponse et remet l'import en file pour un nouveau passage.
   * Une seule réponse passe : la seconde ne trouve plus d'import en attente.
   * Elle tranche chaque doute posé, et lui seul : pas de réponse partielle.
   */
  async answerQuestion(
    input: { id: string; choices: ImportChoice[]; answeredBy: string },
    tx: Transaction
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    try {
      const [candidate] = await tx
        .select({ question: aiPlanImportJobTable.question })
        .from(aiPlanImportJobTable)
        .where(
          and(
            eq(aiPlanImportJobTable.id, input.id),
            isAwaitingAnswer,
            sql`NOT (${isOverdue})`
          )
        )
        .for('update');
      const question = candidate && readImportQuestion(candidate.question);
      if (!question) {
        return failure(AiPlanImportErrorEnum.IMPORT_NOT_AWAITING_ANSWER);
      }
      if (!answersEveryDoubt(question.doubts, input.choices)) {
        return failure(AiPlanImportErrorEnum.ANSWER_MISMATCH);
      }
      const [row] = await tx
        .update(aiPlanImportJobTable)
        .set({
          status: AiPlanImportJobStatusEnum.PENDING,
          question: {
            doubts: question.doubts,
            answer: {
              choices: input.choices,
              answeredBy: input.answeredBy,
              answeredAt: new Date().toISOString(),
            },
          } satisfies ImportQuestion,
          error: null,
          attempt: sql`${aiPlanImportJobTable.attempt} + 1`,
          modifiedAt: new Date().toISOString(),
        })
        .where(and(eq(aiPlanImportJobTable.id, input.id), isAwaitingAnswer))
        .returning(jobColumns);
      return row
        ? success(row)
        : failure(AiPlanImportErrorEnum.IMPORT_NOT_AWAITING_ANSWER);
    } catch (error) {
      this.logger.error(
        `Réponse à la question du job ${input.id}: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }

  /** La file a refusé le nouveau passage : la question se pose de nouveau. */
  async reopenQuestion(input: {
    id: string;
    attempt: number;
  }): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    const job = await this.getById(input.id);
    if (!job.success) return job;
    const question = readImportQuestion(job.data.question);
    return this.updateAndReturn({
      id: input.id,
      attempt: input.attempt,
      patch: {
        status: AiPlanImportJobStatusEnum.AWAITING_ANSWER,
        question: question && { doubts: question.doubts, answer: null },
        modifiedAt: new Date().toISOString(),
      },
      allowedFromStatuses: [AiPlanImportJobStatusEnum.PENDING],
    });
  }

  /**
   * Sans tâche planifiée, chaque démarrage et chaque nouvel import arrêtent les
   * imports restés sans réponse au-delà de la rétention : ils libèrent leur
   * collectivité, et leur point de reprise, qui contient le document, part.
   */
  async expireAwaitingAnswers(tx?: Transaction): Promise<
    Result<
      {
        id: string;
        collectiviteId: number;
        createdBy: string;
        createdPlanId: number | null;
        sourcePath: string;
      }[],
      AiPlanImportError
    >
  > {
    try {
      const rows = await (tx ?? this.db)
        .update(aiPlanImportJobTable)
        .set({
          status: AiPlanImportJobStatusEnum.FAILED,
          error: aiPlanImportJobErrorMessages.QUESTION_EXPIRED,
          checkpoint: null,
          finishedAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString(),
        })
        .where(and(isAwaitingAnswer, isOverdue))
        .returning({
          id: aiPlanImportJobTable.id,
          collectiviteId: aiPlanImportJobTable.collectiviteId,
          createdBy: aiPlanImportJobTable.createdBy,
          createdPlanId: aiPlanImportJobTable.createdPlanId,
          sourcePath: aiPlanImportJobTable.sourcePath,
        });
      return success(rows);
    } catch (error) {
      this.logger.error(
        `Expiration des imports sans réponse: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }

  async saveCheckpoint(
    id: string,
    attempt: number,
    checkpoint: StoredImportCheckpoint
  ): Promise<Result<undefined, AiPlanImportError>> {
    const saved = await this.updateAndReturn({
      id,
      attempt,
      patch: { checkpoint, modifiedAt: new Date().toISOString() },
      allowedFromStatuses: [AiPlanImportJobStatusEnum.RUNNING],
    });
    return saved.success ? success(undefined) : saved;
  }

  async getCheckpoint(
    id: string,
    profile: AiPlanImportProfile = AiPlanImportProfileEnum.GENERIC
  ): Promise<Result<StoredImportCheckpoint | null, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select({
          checkpoint: aiPlanImportJobTable.checkpoint,
          options: aiPlanImportJobTable.options,
        })
        .from(aiPlanImportJobTable)
        .where(eq(aiPlanImportJobTable.id, id))
        .limit(1);
      if (!row) return failure(AiPlanImportErrorEnum.JOB_NOT_FOUND);
      if (
        resolveImportProfile(row.options.profile) !== profile ||
        !this.isSupportedImport(row.options)
      ) {
        return failure(AiPlanImportErrorEnum.INVALID_CHECKPOINT);
      }
      if (row.checkpoint === null) return success(null);
      return this.profiles.parseCheckpoint(row.checkpoint, row.options);
    } catch (error) {
      this.logger.error(
        `Lecture du point de reprise du job ${id}: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  /** L'import reprenable qui a créé ce plan, s'il y en a un. */
  async findResumableByPlan(
    planId: number
  ): Promise<Result<{ jobId: string } | null, AiPlanImportError>> {
    try {
      const [row] = await this.db
        .select({
          jobId: aiPlanImportJobTable.id,
          checkpoint: aiPlanImportJobTable.checkpoint,
          options: aiPlanImportJobTable.options,
        })
        .from(aiPlanImportJobTable)
        .where(and(eq(aiPlanImportJobTable.createdPlanId, planId), isResumable))
        .orderBy(desc(aiPlanImportJobTable.createdAt))
        .limit(1);
      return success(
        row &&
          this.profiles.parseCheckpoint(row.checkpoint, row.options).success
          ? { jobId: row.jobId }
          : null
      );
    } catch (error) {
      this.logger.error(
        `Recherche de l'import reprenable du plan ${planId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(AiPlanImportErrorEnum.GET_JOB_ERROR, toError(error));
    }
  }

  /**
   * Remet en file un import reprenable. Le temps de traitement repart de la
   * reprise : celui passé en échec n'en fait pas partie.
   */
  async resumeFailed(
    id: string,
    tx: Transaction
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    try {
      // Le verrou garde le JSON validé identique à celui que l'on remet en file.
      const [candidate] = await tx
        .select({
          checkpoint: aiPlanImportJobTable.checkpoint,
          options: aiPlanImportJobTable.options,
        })
        .from(aiPlanImportJobTable)
        .where(and(eq(aiPlanImportJobTable.id, id), isResumable))
        .for('update');
      if (
        !candidate ||
        !this.profiles.parseCheckpoint(candidate.checkpoint, candidate.options)
          .success
      ) {
        return failure(AiPlanImportErrorEnum.JOB_NOT_RESUMABLE);
      }

      const [row] = await tx
        .update(aiPlanImportJobTable)
        .set({
          status: AiPlanImportJobStatusEnum.PENDING,
          error: null,
          startedAt: null,
          finishedAt: null,
          attempt: sql`${aiPlanImportJobTable.attempt} + 1`,
          modifiedAt: new Date().toISOString(),
        })
        .where(and(eq(aiPlanImportJobTable.id, id), isResumable))
        .returning(jobColumns);
      return row
        ? success(row)
        : failure(AiPlanImportErrorEnum.JOB_NOT_RESUMABLE);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return failure(AiPlanImportErrorEnum.IN_FLIGHT_JOB_EXISTS);
      }
      this.logger.error(`Reprise du job ${id}: ${getErrorMessage(error)}`);
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }

  /**
   * Le point de reprise d'un échec porte le texte du document : il ne survit
   * pas à la durée de rétention, ni à un nouvel import de la collectivité
   * quand elle est donnée.
   */
  async purgeFailedCheckpoints(
    collectiviteId?: number
  ): Promise<Result<undefined, AiPlanImportError>> {
    const expired = lt(
      aiPlanImportJobTable.modifiedAt,
      sql`now() - make_interval(days => ${AI_PLAN_IMPORT_CHECKPOINT_RETENTION_DAYS})`
    );
    try {
      await this.db
        .update(aiPlanImportJobTable)
        .set({ checkpoint: null })
        .where(
          and(
            eq(aiPlanImportJobTable.status, AiPlanImportJobStatusEnum.FAILED),
            isNotNull(aiPlanImportJobTable.checkpoint),
            collectiviteId === undefined
              ? expired
              : or(
                  eq(aiPlanImportJobTable.collectiviteId, collectiviteId),
                  expired
                )
          )
        );
      return success(undefined);
    } catch (error) {
      this.logger.error(
        `Purge des points de reprise: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }

  async updateStepStates(
    id: string,
    attempt: number,
    stepStates: StepStates
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    return this.updateAndReturn({
      id,
      attempt,
      patch: { stepStates, modifiedAt: new Date().toISOString() },
      allowedFromStatuses: [AiPlanImportJobStatusEnum.RUNNING],
    });
  }

  async markDone(input: {
    id: string;
    attempt: number;
    draft?: PlanDraft;
    report?: ImportReport;
    stepStates: StepStates;
    createdPlanId: number;
    stats?: ImportJobStats;
    tx?: Transaction;
  }): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    return this.updateAndReturn({
      id: input.id,
      attempt: input.attempt,
      patch: {
        status: AiPlanImportJobStatusEnum.DONE,
        draft: this.withReport(input.draft, input.report),
        stepStates: input.stepStates,
        createdPlanId: input.createdPlanId,
        stats: input.stats,
        checkpoint: null,
        finishedAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString(),
      },
      allowedFromStatuses: [AiPlanImportJobStatusEnum.RUNNING],
      tx: input.tx,
    });
  }

  async markFailed(
    input: {
      id: string;
      /** Absent : l'échec vaut quel que soit le passage (échec terminal). */
      attempt?: number;
      error: string;
      /** Absent : l'avancement en base reste celui de la dernière étape. */
      stepStates?: StepStates;
      draft?: PlanDraft;
      report?: ImportReport;
      stats?: ImportJobStats;
      /** Point de reprise devenu inutilisable : l'import n'est plus reprenable. */
      dropCheckpoint?: boolean;
    },
    tx?: Transaction
  ): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    return this.updateAndReturn({
      id: input.id,
      attempt: input.attempt,
      patch: {
        status: AiPlanImportJobStatusEnum.FAILED,
        error: input.error,
        stepStates: input.stepStates,
        draft: this.withReport(input.draft, input.report),
        stats: input.stats,
        ...(input.dropCheckpoint ? { checkpoint: null } : {}),
        finishedAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString(),
      },
      allowedFromStatuses: [
        AiPlanImportJobStatusEnum.PENDING,
        AiPlanImportJobStatusEnum.RUNNING,
      ],
      tx,
    });
  }

  async deleteIfPending(
    id: string
  ): Promise<Result<undefined, AiPlanImportError>> {
    try {
      await this.db
        .delete(aiPlanImportJobTable)
        .where(
          and(
            eq(aiPlanImportJobTable.id, id),
            eq(aiPlanImportJobTable.status, AiPlanImportJobStatusEnum.PENDING)
          )
        );
      return success(undefined);
    } catch (error) {
      this.logger.error(
        `Suppression du job pending ${id}: ${getErrorMessage(error)}`
      );
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }

  private withReport(
    draft: PlanDraft | undefined,
    report: ImportReport | undefined
  ) {
    if (report === undefined) return draft;
    return {
      ...(draft ?? {
        actions: [],
        qualitativeReview: report.qualitativeReview,
      }),
      report,
    };
  }

  /**
   * `attempt` : seule l'exécution du passage en cours écrit. Une exécution
   * remplacée par une reprise (verrou BullMQ perdu) ne touche plus au job.
   */
  private async updateAndReturn({
    id,
    attempt,
    patch,
    allowedFromStatuses,
    tx,
  }: {
    id: string;
    attempt?: number;
    patch: PgUpdateSetSource<typeof aiPlanImportJobTable>;
    allowedFromStatuses: AiPlanImportJobStatus[];
    tx?: Transaction;
  }): Promise<Result<AiPlanImportJob, AiPlanImportError>> {
    try {
      const [row] = await (tx ?? this.db)
        .update(aiPlanImportJobTable)
        .set(patch)
        .where(
          and(
            eq(aiPlanImportJobTable.id, id),
            inArray(aiPlanImportJobTable.status, allowedFromStatuses),
            attempt === undefined
              ? undefined
              : eq(aiPlanImportJobTable.attempt, attempt)
          )
        )
        .returning(jobColumns);

      if (!row) {
        return failure(AiPlanImportErrorEnum.JOB_NOT_FOUND);
      }

      return success(row);
    } catch (error) {
      this.logger.error(`Mise à jour du job ${id}: ${getErrorMessage(error)}`);
      return failure(AiPlanImportErrorEnum.UPDATE_JOB_ERROR, toError(error));
    }
  }
}

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(getErrorMessage(error));
