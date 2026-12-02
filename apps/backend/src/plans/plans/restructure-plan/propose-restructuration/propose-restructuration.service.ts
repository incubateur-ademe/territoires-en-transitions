import { Injectable, Logger } from '@nestjs/common';
import { CollectiviteBucketRepository } from '@tet/backend/collectivites/documents/collectivite-bucket.repository';
import { normalizeExtractedActions } from '@tet/backend/plans/ai-plan-import/adapters/extracted-action-to-import-action';
import { AI_PLAN_IMPORT_MAX_SOURCE_BYTES } from '@tet/backend/plans/ai-plan-import/ai-plan-import.constants';
import {
  DOCX_MIME,
  XLSX_MIME,
} from '@tet/backend/plans/ai-plan-import/enqueue-import/detect-source-mime-type';
import { AiPlanImportProfileEnum } from '@tet/backend/plans/ai-plan-import/models/import-profile';
import { readImportSource } from '@tet/backend/plans/ai-plan-import/pipeline/read-document/read-import-source';
import {
  describePipelineError,
  runImportPipeline,
} from '@tet/backend/plans/ai-plan-import/pipeline/run-import-pipeline';
import { EffetAttenduService } from '@tet/backend/shared/effet-attendu/effet-attendu.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { getErrorMessage } from '@tet/domain/utils';
import {
  buildProposition,
  extractActionNumeros,
} from '../build-proposition/build-proposition.rules';
import { PlanToucheRepository } from '../detect-plan-touche/plan-touche.repository';
import {
  PlanRestructurationMotif,
  PlanRestructurationStatus,
} from '../models/plan-restructuration';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import {
  planRepriseReference,
  RESTRUCTURE_PLAN_ACTOR_ID,
} from '../restructure-plan.constants';
import { RestructurePlanError } from '../restructure-plan.errors';
import { ListPlanDocumentsRepository } from '../select-plan-document/list-plan-documents.repository';
import {
  selectPlanDocument,
  SelectedPlanDocument,
} from '../select-plan-document/select-plan-document.rules';
import { ProposeRestructurationRepository } from './propose-restructuration.repository';

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: XLSX_MIME,
  csv: 'text/csv',
  docx: DOCX_MIME,
};

const mimeTypeOf = (filename: string): string | null =>
  MIME_BY_EXTENSION[filename.split('.').pop()?.toLowerCase() ?? ''] ?? null;

type ProposeOutcome = { status: PlanRestructurationStatus };

/** `generation` : `created_at` de la mise en file du job ; une remise en file postérieure n'est pas écrasée. */
type ProposeOptions = { generation?: string };

@Injectable()
export class ProposeRestructurationService {
  private readonly logger = new Logger(ProposeRestructurationService.name);

  constructor(
    private readonly restructurations: PlanRestructurationRepository,
    private readonly repository: ProposeRestructurationRepository,
    private readonly planTouche: PlanToucheRepository,
    private readonly planDocuments: ListPlanDocumentsRepository,
    private readonly buckets: CollectiviteBucketRepository,
    private readonly documentStorage: DocumentStorageService,
    private readonly effetAttenduService: EffetAttenduService,
    private readonly llm: LlmService
  ) {}

  async propose(
    planId: number,
    { generation }: ProposeOptions = {}
  ): Promise<Result<ProposeOutcome, RestructurePlanError>> {
    let row: Awaited<ReturnType<PlanRestructurationRepository['get']>>;
    try {
      row = await this.restructurations.get(planId);
    } catch (error) {
      return this.databaseError(planId, error);
    }
    if (!row) return failure('PLAN_NOT_FOUND');
    // Une proposition faite (ou écartée) ne se refait pas : job en double, reprise après arrêt.
    if (row.status !== 'en_file') return success({ status: row.status });

    try {
      return await this.proposeQueued(planId, generation);
    } catch (error) {
      // Une ligne laissée en_file ne repartirait jamais : enqueue ne reprend que les échecs.
      const erreur = getErrorMessage(error) || 'erreur inattendue';
      this.logger.error(`Plan ${planId}: proposition interrompue (${erreur})`);
      try {
        return await this.settle(
          planId,
          'echec',
          await this.restructurations.markEchec(
            planId,
            'erreur_modele',
            erreur,
            'en_file',
            generation
          )
        );
      } catch (markError) {
        return this.databaseError(planId, markError);
      }
    }
  }

  private databaseError(
    planId: number,
    error: unknown
  ): Result<never, RestructurePlanError> {
    this.logger.error(
      `Plan ${planId}: base inaccessible (${getErrorMessage(error)})`
    );
    return failure(
      'DATABASE_ERROR',
      error instanceof Error ? error : undefined
    );
  }

  private async proposeQueued(
    planId: number,
    generation: string | undefined
  ): Promise<Result<ProposeOutcome, RestructurePlanError>> {
    const plan = await this.repository.getPlan(planId);
    if (!plan) return failure('PLAN_NOT_FOUND');
    if (plan.source !== 'reprise_tec') return failure('NOT_A_PLAN_REPRIS');

    const demarcheId = await this.repository.findDemarcheId(planId);
    if (demarcheId === null) {
      return this.ecarter(planId, 'sans_demarche', generation);
    }

    const touched = await this.planTouche.isTouched(planId, {
      reference: planRepriseReference(plan.createdAt),
      actorId: RESTRUCTURE_PLAN_ACTOR_ID,
      knownAxeIds: [],
    });
    if (touched) return this.ecarter(planId, 'plan_touche', generation);

    const selected = selectPlanDocument(
      await this.planDocuments.listForDemarche(demarcheId)
    );
    if (!selected.success) {
      return this.ecarter(planId, selected.error, generation);
    }

    const source = await this.downloadDocument(
      plan.collectiviteId,
      selected.data
    );
    if (!source.success) return this.ecarter(planId, source.error, generation);

    const document = await readImportSource(this.llm, source.data);
    if (!document.success) {
      this.logger.warn(
        `Plan ${planId}: document illisible (${document.error.kind})`
      );
      return this.ecarter(planId, 'lecture_impossible', generation);
    }

    const outcome = await runImportPipeline(this.llm, {
      document: document.data,
      profile: AiPlanImportProfileEnum.PCAET,
      instructions: '',
      disabledFields: [],
      currentDate: new Date().toISOString(),
      withVerifications: true,
      withSousActions: false,
      withSecteurs: true,
      pauseOnQuestion: false,
      effetsAttendus: await this.effetAttenduService.getEffetAttendu(),
    });
    if (outcome.status !== 'done') {
      // Sans `pauseOnQuestion`, le pipeline ne s'arrête que sur une erreur.
      const erreur =
        outcome.status === 'failed'
          ? describePipelineError(outcome.error)
          : outcome.status;
      return this.settle(
        planId,
        'echec',
        await this.restructurations.markEchec(
          planId,
          'erreur_modele',
          erreur,
          'en_file',
          generation
        )
      );
    }

    const { actions } = normalizeExtractedActions(outcome.draft.actions);
    const { proposition, status, motif } = buildProposition({
      document: {
        origin: selected.data.origin,
        fichierId: selected.data.fichierId,
        filename: selected.data.filename,
      },
      fiches: await this.repository.listRootFiches(planId),
      actions,
      numeros: extractActionNumeros(outcome.draft.actions, actions),
    });
    const saved = await this.restructurations.saveProposition(
      planId,
      { status, motif, fichierId: selected.data.fichierId, proposition },
      'en_file',
      generation
    );
    return this.settle(planId, status, saved);
  }

  private async ecarter(
    planId: number,
    motif: PlanRestructurationMotif,
    generation: string | undefined
  ): Promise<Result<ProposeOutcome, RestructurePlanError>> {
    return this.settle(
      planId,
      'ecartee',
      await this.restructurations.markEcartee(
        planId,
        motif,
        'en_file',
        generation
      )
    );
  }

  /** Ligne sortie de la file ou remise en file pendant la proposition : on rend son statut réel. */
  private async settle(
    planId: number,
    status: PlanRestructurationStatus,
    written: boolean
  ): Promise<Result<ProposeOutcome, RestructurePlanError>> {
    if (written) return success({ status });
    const row = await this.restructurations.get(planId);
    if (!row) return failure('PLAN_NOT_FOUND');
    this.logger.warn(
      `Plan ${planId}: ligne passée en ${row.status} ou remise en file pendant la proposition, ${status} non écrit`
    );
    return success({ status: row.status });
  }

  /** `sizeBytes` est nul quand l'objet manque au stockage : la taille se vérifie ici. */
  private async downloadDocument(
    collectiviteId: number,
    selected: SelectedPlanDocument
  ): Promise<
    Result<
      { buffer: Buffer; mimeType: string },
      Extract<
        PlanRestructurationMotif,
        'format_non_lu' | 'lecture_impossible' | 'document_trop_gros'
      >
    >
  > {
    const mimeType = mimeTypeOf(selected.filename);
    if (mimeType === null) return failure('format_non_lu');

    const bucketId = await this.buckets.findBucketId(collectiviteId);
    if (bucketId === undefined) return failure('lecture_impossible');

    const downloaded = await this.documentStorage.downloadDocument({
      bucketId,
      key: selected.hash,
    });
    if (!downloaded.success) return failure('lecture_impossible');
    if (downloaded.data.buffer.length > AI_PLAN_IMPORT_MAX_SOURCE_BYTES) {
      return failure('document_trop_gros');
    }
    return success({ buffer: downloaded.data.buffer, mimeType });
  }
}
