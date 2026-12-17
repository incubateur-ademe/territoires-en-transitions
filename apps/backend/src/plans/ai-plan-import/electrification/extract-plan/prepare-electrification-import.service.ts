import { CorrectionsChoice } from '../../models/document-corrections';
import { AwaitingAnswer } from '../../generate-import-draft/generate-import.types';
import { ElectrificationCorrectionsRules } from './electrification-corrections.rules';
import { ElectrificationDataService } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.service';
import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ResourceType } from '@tet/domain/users';
import { ReadDocument } from '../../pipeline/document/document-page';
import { electrificationEngagementsErrors } from '../resolve-engagements/electrification-engagements.errors';
import { ImportIssue } from '../../models/import-issue';
import {
  ResolvedElectrificationFiches,
  resolveElectrificationFichesInputSchema,
} from '../resolve-fiches/electrification-fiches.schema';
import { ResolveElectrificationFichesService } from '../resolve-fiches/resolve-electrification-fiches.service';
import {
  ElectrificationExtractionCheckpoint,
  electrificationExtractionCheckpointSchema,
} from './electrification-extraction-checkpoint.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationExtractionRules } from './electrification-extraction.rules';
import { InterpretElectrificationValues } from './interpret-electrification-values';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { ElectrificationEngagementMatchingRules } from './electrification-engagement-matching.rules';

type Prepared = {
  checkpoint: ElectrificationExtractionCheckpoint;
  prepared: ResolvedElectrificationFiches;
};
type PrepareInput = {
  collectiviteId: number;
  catalogueVersion: string;
  onCheckpoint?: (
    checkpoint: ElectrificationExtractionCheckpoint
  ) => Promise<void>;
  signal?: AbortSignal;
} & (
  | { document: ReadDocument; resumeFrom?: never }
  | { document?: never; resumeFrom: unknown }
);

/** Préparation sans écriture métier, réutilisée à la reprise et avant persistance. */
@Injectable()
export class PrepareElectrificationImportService {
  constructor(
    private readonly data: ElectrificationDataService,
    private readonly resolver: ResolveElectrificationFichesService,
    private readonly permissions: PermissionService,
    private readonly llm: LlmService
  ) {}

  prepare(
    input: PrepareInput & { interactive?: false },
    context: ServiceSecondArg
  ): Promise<Result<Prepared, ImportIssue[]>>;
  prepare(
    input: PrepareInput & { interactive: true; choice?: CorrectionsChoice },
    context: ServiceSecondArg
  ): Promise<Result<Prepared | AwaitingAnswer, ImportIssue[]>>;
  async prepare(
    input: PrepareInput & { interactive?: boolean; choice?: CorrectionsChoice },
    context: ServiceSecondArg
  ): Promise<Result<Prepared | AwaitingAnswer, ImportIssue[]>> {
    if (
      typeof input.catalogueVersion !== 'string' ||
      !input.catalogueVersion.trim() ||
      !resolveElectrificationFichesInputSchema.shape.collectiviteId.safeParse(
        input.collectiviteId
      ).success
    ) {
      return failure([
        {
          code: 'INVALID_ELECTRIFICATION_INPUT',
          ...electrificationEngagementsErrors.INVALID_ELECTRIFICATION_INPUT,
        },
      ]);
    }
    // Vérifier avant la lecture ; le résolveur revérifie aussi au moment
    // de lire les objets TeT, notamment lors d'une reprise.
    const permission = await this.permissions.isAllowed(
      context.user,
      'plans.fiches.import',
      ResourceType.COLLECTIVITE,
      { collectiviteId: input.collectiviteId }
    );
    if (!permission.success)
      return failure([
        {
          code: 'UNAUTHORIZED',
          ...electrificationEngagementsErrors.UNAUTHORIZED,
        },
      ]);
    const catalogue = await this.data.getCatalogue(input.catalogueVersion);
    if (!catalogue.success) {
      const code =
        catalogue.error === 'STORAGE_ERROR'
          ? 'ELECTRIFICATION_CATALOGUE_UNREADABLE'
          : 'UNSUPPORTED_ELECTRIFICATION_CATALOGUE';
      return failure([{ code, ...electrificationEngagementsErrors[code] }]);
    }
    let checkpoint: ElectrificationExtractionCheckpoint;
    if (input.document) {
      const extraction = await InterpretElectrificationValues.run({
        llm: this.llm,
        document: input.document,
        catalogue: catalogue.data,
        signal: input.signal,
        interactive: input.interactive,
      });
      if (!extraction.success) return extraction;
      checkpoint = extraction.data;
    } else {
      const parsed = electrificationExtractionCheckpointSchema.safeParse(
        input.resumeFrom
      );
      if (
        !parsed.success ||
        parsed.data.catalogueVersion !== catalogue.data.version
      ) {
        return failure([
          Errors.issue('INCOMPATIBLE_ELECTRIFICATION_CHECKPOINT'),
        ]);
      }
      checkpoint = parsed.data;
    }
    if (checkpoint.review) {
      if (input.interactive && !input.choice) {
        await input.onCheckpoint?.(checkpoint);
        return success({
          awaitingAnswer: true,
          doubts: [
            { kind: 'document-corrections', items: checkpoint.review.items },
          ],
        });
      }
      if (
        !input.interactive ||
        !input.choice ||
        !ElectrificationCorrectionsRules.apply(checkpoint, input.choice)
      ) {
        return failure([
          Errors.issue('INCOMPATIBLE_ELECTRIFICATION_CHECKPOINT'),
        ]);
      }
    }
    const draft = ElectrificationExtractionRules.adapt(
      checkpoint.response,
      checkpoint.sources
    );
    if (!draft.success) return draft;
    const matchingReport = ElectrificationEngagementMatchingRules.report(
      checkpoint,
      catalogue.data
    );
    if (!matchingReport.success) return matchingReport;
    // La reprise résout à nouveau les références à partir du brouillon conservé.
    await input.onCheckpoint?.(checkpoint);
    const resolved = await this.resolver.resolve(
      {
        ...draft.data,
        collectiviteId: input.collectiviteId,
        catalogueVersion: catalogue.data.version,
      },
      context
    );
    if (!resolved.success) return resolved;
    resolved.data.report.issues.unshift(
      ...checkpoint.warnings,
      ...matchingReport.data
    );
    return success({ checkpoint, prepared: resolved.data });
  }
}
