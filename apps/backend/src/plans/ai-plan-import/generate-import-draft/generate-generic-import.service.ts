import { Injectable, Logger } from '@nestjs/common';
import { EnqueueCompletePlanSecteursService } from '@tet/backend/plans/fiches/fiche-secteurs/complete-plan-secteurs/enqueue-complete-plan-secteurs.service';
import {
  MAX_FICHE_TITLE_LENGTH,
  normalizeExtractedActions,
} from '../adapters/extracted-action-to-import-action';
import { ImportPlanInput } from '@tet/backend/plans/plans/import-plan-aggregate/import-plan.input';
import { ImportErrors } from '@tet/backend/plans/plans/import-plan-aggregate/import.errors';
import {
  ImportPlanOutput,
  ImportPlanService,
} from '@tet/backend/plans/plans/import-plan-aggregate/import-plan.service';
import { ListPlanTypesService } from '@tet/backend/plans/plans/list-plan-types/list-plan-types.service';
import { PlanVerificationRepository } from '@tet/backend/plans/plans/verify-plan/plan-verification.repository';
import { EffetAttenduService } from '@tet/backend/shared/effet-attendu/effet-attendu.service';
import { buildRequesterUser } from '@tet/backend/users/models/auth.models';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { failure, success, Result } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { getErrorMessage } from '@tet/domain/utils';
import { AI_PLAN_IMPORT_SOURCE_BUCKET } from '../ai-plan-import.constants';
import { AiPlanImportJobRepository } from '../ai-plan-import-job.repository';
import {
  aiPlanImportErrorMessages,
  aiPlanImportJobErrorMessages,
} from '../ai-plan-import.errors';
import { computeContentMetrics } from '../pipeline/compute-import-metrics';
import { ImportJobTelemetry } from './import-job-telemetry';
import { AiPlanImportJob } from '../models/ai-plan-import-job';
import {
  ImportCheckpoint,
  StoredImportCheckpoint,
  parseImportCheckpoint,
} from '../models/import-checkpoint';
import type { ImportIssue } from '../models/import-issue';
import { PlanDraft } from '../models/plan-draft';
import { AiPlanImportProfileEnum } from '../models/import-profile';
import {
  readImportQuestion,
  toReadingChoices,
} from '../models/import-question';
import { describePlanType } from '../prompts/plan-framing';
import { countPlanContent } from './count-plan-content';
import { draftToImportPlanInput } from './draft-to-import-plan-input';
import { readImportSource } from '../pipeline/read-document/read-import-source';
import { ReadDocument } from '../pipeline/document/document-page';
import {
  describePipelineError,
  isCheckpointUsableBy,
  PipelineOutcome,
  runImportPipeline,
  StepStates,
} from '../pipeline/run-import-pipeline';
import { ImportGenerationErrors } from './generate-import.errors';
import {
  AwaitingAnswer,
  GeneratedImport,
  ImportFailureOptions,
  ImportGenerationFailure,
  ImportGenerator,
} from './generate-import.types';
import { CompletePlanImportService } from './complete-plan-import.service';

/** Pipeline générique et PCAET, avec son brouillon et ses étapes historiques. */
@Injectable()
export class GenerateGenericImportService implements ImportGenerator {
  private readonly logger = new Logger(GenerateGenericImportService.name);
  constructor(
    private readonly jobRepository: AiPlanImportJobRepository,
    private readonly documentStorage: DocumentStorageService,
    private readonly llm: LlmService,
    private readonly importPlanService: ImportPlanService,
    private readonly planVerificationRepository: PlanVerificationRepository,
    private readonly transactionManager: TransactionManager,
    private readonly effetAttenduService: EffetAttenduService,
    private readonly enqueueCompletePlanSecteursService: EnqueueCompletePlanSecteursService,
    private readonly completion: CompletePlanImportService,
    private readonly listPlanTypes: ListPlanTypesService
  ) {}

  async generate(
    job: AiPlanImportJob,
    storedCheckpoint: StoredImportCheckpoint | null,
    telemetry: ImportJobTelemetry
  ): Promise<
    Result<GeneratedImport | AwaitingAnswer, ImportGenerationFailure>
  > {
    const { attempt } = job;
    const parsed = storedCheckpoint
      ? parseImportCheckpoint(storedCheckpoint)
      : null;
    if (parsed && !parsed.success) {
      return this.failed(
        aiPlanImportErrorMessages.INVALID_CHECKPOINT,
        'checkpoint_unsupported',
        { attempt }
      );
    }
    const checkpoint = parsed?.data ?? null;
    const usable =
      checkpoint && isCheckpointUsableBy(checkpoint, this.llm)
        ? checkpoint
        : null;

    let start:
      | { document: ReadDocument; currentDate: string }
      | { resumeFrom: ImportCheckpoint; currentDate: string };
    if (usable) {
      this.logger.log(
        `Import ${job.id}: reprise après l'étape ${usable.completedStep}`
      );
      telemetry.restoreDocument(usable.documentStats);
      start = {
        resumeFrom: {
          ...usable,
          documentKind: usable.documentKind ?? usable.documentStats?.kind,
        },
        currentDate: usable.currentDate,
      };
    } else {
      const source = await this.tryDownloadSource(job.sourcePath);
      if (source === null) {
        // Le document est supprimé dès le premier échec : un point de reprise
        // d'un autre format ou d'un autre modèle ne peut plus servir.
        return checkpoint
          ? this.failed(
              aiPlanImportJobErrorMessages.CHECKPOINT_UNUSABLE,
              'checkpoint_unusable',
              { attempt, dropCheckpoint: true }
            )
          : this.failed(
              aiPlanImportJobErrorMessages.SOURCE_UNREADABLE,
              'source_unreadable',
              { attempt }
            );
      }
      if (checkpoint) {
        this.logger.warn(
          `Import ${job.id}: point de reprise inutilisable par le modèle configuré, reprise du document`
        );
      }

      const document = await telemetry.measureDocument(() =>
        readImportSource(this.llm, source)
      );
      if (!document.success) {
        const issue = ImportGenerationErrors.fromDocument(document.error);
        return this.failed(issue.message, document.error.kind, {
          attempt,
          stats: telemetry.stats(),
          report: { issues: [issue], qualitativeReview: null },
        });
      }
      telemetry.setDocument(source, document.data);
      start = {
        document: document.data,
        currentDate: new Date().toISOString(),
      };
    }

    const ocrFailedPages =
      'resumeFrom' in start
        ? start.resumeFrom.ocrFailedPages ?? []
        : start.document.ocrFailures.map(({ pageIndex }) => pageIndex);
    // Sans point de reprise de la lecture, une réponse ne pourrait rien reprendre.
    let readingSaved = usable !== null;
    const effetsAttendus = await this.effetAttenduService.getEffetAttendu();
    const planTypeLabel = await this.readPlanTypeLabel(job);
    const question = readImportQuestion(job.question);
    const outcome = await runImportPipeline(this.llm, {
      ...start,
      profile:
        job.options.profile === AiPlanImportProfileEnum.PCAET
          ? AiPlanImportProfileEnum.PCAET
          : AiPlanImportProfileEnum.GENERIC,
      instructions: job.options.instructions,
      disabledFields: job.options.disabledFields,
      withVerifications: job.options.withVerifications,
      withSousActions: job.options.withSousActions,
      withSecteurs: job.options.withSecteurs ?? false,
      pauseOnQuestion: true,
      readingChoices: question?.answer
        ? toReadingChoices(question.doubts, question.answer.choices)
        : undefined,
      planTypeLabel,
      effetsAttendus,
      onStepStatesChange: async (stepStates) => {
        await this.jobRepository.updateStepStates(job.id, attempt, stepStates);
      },
      onStepRun: (run) => telemetry.record(run),
      onCheckpoint: async (pipelineCheckpoint) => {
        const saved = await this.jobRepository.saveCheckpoint(job.id, attempt, {
          ...pipelineCheckpoint,
          documentStats: telemetry.documentStats(),
          ...(ocrFailedPages.length && { ocrFailedPages }),
        });
        if (saved.success && pipelineCheckpoint.completedStep === 'reading') {
          readingSaved = true;
        }
        if (!saved.success) {
          // L'import continue, mais ne pourra pas reprendre à cette étape.
          this.logger.error(
            `Import ${job.id}: point de reprise après ${pipelineCheckpoint.completedStep} non enregistré (${saved.error})`
          );
        }
      },
    });
    telemetry.addWarnings(outcome.warnings.length);

    for (const warning of outcome.warnings) {
      this.logger.warn(`Import ${job.id}: ${warning}`);
    }
    if (outcome.status === 'awaiting_answer') {
      return this.pauseForQuestion(job, outcome, readingSaved);
    }
    if (outcome.status === 'failed') {
      const { error } = outcome;
      // Un abandon motivé se refait à l'identique : rien à reprendre.
      const abandoned = error.kind === 'analysis_abandoned' ? error : null;
      return this.failed(
        ImportGenerationErrors.fromPipeline(outcome.failedStep, error),
        abandoned ? describePipelineError(abandoned) : error.kind,
        {
          attempt,
          stepStates: outcome.stepStates,
          failedStep: outcome.failedStep,
          stats: telemetry.stats(),
          ...(abandoned && {
            report: ImportGenerationErrors.abandonReport(abandoned),
            dropCheckpoint: true,
          }),
        }
      );
    }

    const imported = await this.persistDraftAsPlan(
      job,
      outcome.draft,
      outcome.stepStates,
      telemetry,
      ocrFailedPages
    );
    if (!imported.success) return imported;

    try {
      await this.enqueueCompletePlanSecteursService.enqueue({
        planIds: [imported.data.planId],
        collectiviteId: job.collectiviteId,
        userId: job.createdBy,
      });
    } catch (error) {
      this.logger.error(
        `Import ${job.id}: complétion des secteurs impossible`,
        error
      );
    }
    return imported;
  }

  /** Le cadrage est un plus : sa lecture en échec ne bloque pas l'import. */
  private async readPlanTypeLabel(
    job: AiPlanImportJob
  ): Promise<string | undefined> {
    const planTypeId = job.options.planType;
    if (planTypeId === undefined) return undefined;
    try {
      const planTypes = await this.listPlanTypes.listPlanTypes();
      return describePlanType(planTypes.find(({ id }) => id === planTypeId));
    } catch (error) {
      this.logger.warn(
        `Import ${job.id}: type de plan illisible, cadrage par défaut`,
        error
      );
      return undefined;
    }
  }

  private async persistDraftAsPlan(
    job: AiPlanImportJob,
    draft: PlanDraft,
    stepStates: StepStates,
    telemetry: ImportJobTelemetry,
    ocrFailedPages: number[]
  ): Promise<Result<GeneratedImport, ImportGenerationFailure>> {
    const {
      actions,
      dateWarnings,
      truncatedCount,
      duplicateCount,
      removedDescriptionLines,
      removedObjectifSousActions,
    } = normalizeExtractedActions(draft.actions);
    const issues: ImportIssue[] = [];
    if (truncatedCount > 0) {
      this.logger.warn(
        `Import ${job.id}: ${truncatedCount} title(s) truncated to ${MAX_FICHE_TITLE_LENGTH} chars before plan creation`
      );
    }
    if (duplicateCount > 0) {
      this.logger.warn(
        `Import ${job.id}: ${duplicateCount} duplicate action(s) skipped before plan creation`
      );
    }
    if (removedDescriptionLines > 0 || removedObjectifSousActions > 0) {
      this.logger.warn(
        `Import ${job.id}: ${removedDescriptionLines} description line(s) and ${removedObjectifSousActions} sous-action(s) repeating another field removed before plan creation`
      );
    }

    if (ocrFailedPages.length) {
      issues.push(ImportGenerationErrors.ocrIssue(ocrFailedPages, 'warning'));
    }
    const normalizedDraft: PlanDraft = {
      actions,
      qualitativeReview: draft.qualitativeReview,
    };
    const planInput = draftToImportPlanInput({
      actions,
      planName: job.options.planName,
      planType: job.options.planType,
    });

    issues.push(...dateWarnings);
    telemetry.setContent({
      ...computeContentMetrics(actions),
      extracted: draft.actions.length,
      duplicates: duplicateCount,
      truncatedTitles: truncatedCount,
      removedDescriptionLines,
      removedObjectifSousActions,
      scored: actions.filter((action) => action.confidence !== null).length,
      improved: actions.filter((action) => action.confidence?.amelioree).length,
      fichesCreated: planInput.actions.length,
      hasQualitativeReview: draft.qualitativeReview !== null,
    });
    telemetry.addWarnings(issues.length);
    const stats = telemetry.stats();

    const persist = () =>
      this.transactionManager.executeSingle<ImportPlanOutput, string>(
        async (tx) => {
          const imported = await this.createPlan(planInput, job, tx);
          if (!imported.success) {
            return imported;
          }
          const { planId } = imported.data;
          // Job lancé avant que le plan ne soit créé à l'enfilement.
          if (job.createdPlanId === null) {
            await this.planVerificationRepository.markAsImporting(planId, tx);
          }
          const completed = await this.completion.complete(
            {
              job,
              planId,
              draft: normalizedDraft,
              stepStates,
              stats,
              report: issues.length
                ? { issues, qualitativeReview: draft.qualitativeReview }
                : undefined,
            },
            tx
          );
          return completed.success ? success(imported.data) : completed;
        }
      );
    const created = await telemetry.measure('persistence', persist, (result) =>
      result.success
        ? { status: 'ok', details: { fichesCreated: planInput.actions.length } }
        : { status: 'failed', error: 'plan_creation_failed' }
    );

    if (!created.success) {
      return this.failed(created.error, 'plan_creation_failed', {
        attempt: job.attempt,
        draft: normalizedDraft,
        stats,
      });
    }

    return success({
      ...created.data,
      recap: countPlanContent(planInput),
      stats,
    });
  }

  private async createPlan(
    planInput: ImportPlanInput,
    job: AiPlanImportJob,
    tx: Transaction
  ): Promise<Result<ImportPlanOutput, string>> {
    try {
      const saved = await this.importPlanService.save({
        planInput,
        collectiviteId: job.collectiviteId,
        user: buildRequesterUser(job.createdBy),
        planId: job.createdPlanId ?? undefined,
        tx,
      });
      return saved.success
        ? success(saved.data)
        : this.planCreationFailed(job.id, saved.error, saved.cause);
    } catch (error) {
      return this.planCreationFailed(job.id, null, error);
    }
  }

  /**
   * Le message du job est montré à l'utilisateur : il reste métier. La cause
   * technique, noms de tables et de contraintes compris, ne va qu'aux journaux.
   */
  private planCreationFailed(
    jobId: string,
    error: ImportErrors | null,
    cause: unknown
  ): Result<never, string> {
    const message = ImportGenerationErrors.planCreation(error);
    this.logger.error(
      `Import ${jobId}: ${message} (${getErrorMessage(
        rootCause(cause ?? error)
      )})`
    );
    return failure(message);
  }

  private async pauseForQuestion(
    job: AiPlanImportJob,
    outcome: Extract<PipelineOutcome, { status: 'awaiting_answer' }>,
    readingSaved: boolean
  ): Promise<Result<AwaitingAnswer, ImportGenerationFailure>> {
    const failedPause = () =>
      this.failed(
        aiPlanImportJobErrorMessages.QUESTION_UNRECORDED,
        'question_unrecorded',
        { attempt: job.attempt, stepStates: outcome.stepStates }
      );
    if (!readingSaved) return failedPause();
    const paused = await this.jobRepository.pauseForQuestion({
      id: job.id,
      attempt: job.attempt,
      doubts: outcome.doubts,
      stepStates: outcome.stepStates,
    });
    if (!paused.success) {
      this.logger.error(
        `Import ${job.id}: question non enregistrée (${paused.error})`
      );
      return failedPause();
    }
    this.logger.log(`Import ${job.id}: en attente de précisions`);
    return success({ awaitingAnswer: true, doubts: outcome.doubts });
  }

  private failed(
    message: string,
    reason: string,
    options: ImportFailureOptions = {}
  ): Result<never, ImportGenerationFailure> {
    return failure({ message, reason, ...options });
  }

  private async tryDownloadSource(
    sourcePath: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const downloaded = await this.documentStorage.downloadDocument({
      bucketId: AI_PLAN_IMPORT_SOURCE_BUCKET,
      key: sourcePath,
    });
    return downloaded.success ? downloaded.data : null;
  }
}

/** Sous une erreur Drizzle, qui cite la requête, l'erreur Postgres. */
const rootCause = (error: unknown): unknown => {
  let current = error;
  while (current instanceof Error && current.cause instanceof Error) {
    current = current.cause;
  }
  return current;
};
