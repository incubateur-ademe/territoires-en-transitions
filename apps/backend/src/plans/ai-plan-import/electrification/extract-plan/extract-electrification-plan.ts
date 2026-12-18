import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { AiPlanImportProfileEnum } from '../../models/import-profile';
import { ReadDocument } from '../../pipeline/document/document-page';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationCorrectionsRules } from './electrification-corrections.rules';
import { ElectrificationDocumentRules } from './electrification-document.rules';
import { ElectrificationEngagementsDocumentRules } from './electrification-engagements-document.rules';
import {
  electrificationExtractionCheckpointSchema,
  ElectrificationExtractionCheckpoint,
} from './electrification-extraction-checkpoint.schema';
import { ElectrificationExtractionRules } from './electrification-extraction.rules';
import { ElectrificationExtractionResponse } from './electrification-extraction.schema';
import { ElectrificationFichesDocumentRules } from './electrification-fiches-document.rules';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

/** Lecture déterministe du canevas officiel ; aucun accès à la base ni au modèle. */
export class ExtractElectrificationPlan {
  static run({
    document,
    catalogue,
    signal,
    valueContext,
  }: {
    document: ReadDocument;
    catalogue: ElectrificationConfig;
    signal?: AbortSignal;
    valueContext?: ElectrificationValueContext;
  }): Result<ElectrificationExtractionCheckpoint, ImportIssue[]> {
    signal?.throwIfAborted();
    const warnings: ImportIssue[] = [];
    const selected = ElectrificationDocumentRules.read(document);
    if (!selected.success) return selected;
    const review: ElectrificationExtractionCheckpoint['review'] =
      valueContext?.pendingEngagements
        ? { items: [], candidates: [] }
        : undefined;
    valueContext = {
      review,
      ...valueContext,
      documentKind: selected.data.documentKind,
      onWarning: (issue) => warnings.push(issue),
    };
    const response: ElectrificationExtractionResponse = {
      engagements: [],
      axes: [],
      fiches: [],
    };
    const issues: ImportIssue[] = [];
    for (const table of selected.data.tables) {
      if (table.section === 'A') {
        const engagements = ElectrificationEngagementsDocumentRules.parse(
          table.rows,
          catalogue,
          valueContext
        );
        if (!engagements.success) issues.push(...engagements.error);
        else response.engagements.push(...engagements.data);
      } else {
        const fiche = ElectrificationFichesDocumentRules.parse(
          table.rows,
          catalogue,
          valueContext
        );
        if (!fiche.success) issues.push(...fiche.error);
        else if (fiche.data) {
          response.axes.push(fiche.data.axe);
          response.fiches.push(fiche.data.fiche);
        }
      }
    }
    if (issues.length) return failure(issues);
    if (
      review?.candidates.length &&
      !ElectrificationCorrectionsRules.restrictSelections(
        review,
        response.engagements
      )
    ) {
      return failure([Errors.issue('CONFLICTING_ELECTRIFICATION_ENGAGEMENTS')]);
    }
    const draft = ElectrificationExtractionRules.adapt(
      response,
      selected.data.sources
    );
    // Tant que tous les engagements attendent confirmation, le brouillon peut être vide.
    if (
      !draft.success &&
      !(
        review?.candidates.length &&
        draft.error.every(
          (issue) => issue.code === 'INVALID_ELECTRIFICATION_DOCUMENT'
        )
      )
    )
      return draft;
    return success({
      profile: AiPlanImportProfileEnum.ELECTRIFICATION,
      schemaVersion:
        electrificationExtractionCheckpointSchema.shape.schemaVersion.value,
      engagementInterpretations: valueContext?.engagementInterpretations ?? [],

      catalogueVersion: catalogue.version,
      documentKind: selected.data.documentKind,
      response,
      ...(review?.items.length ? { review } : {}),
      sources: selected.data.sources,
      interpretations: valueContext?.interpretations ?? [],
      fieldInterpretations: valueContext?.fieldInterpretations ?? [],
      warnings: [
        ...new Map(
          warnings.map((issue) => [JSON.stringify(issue), issue])
        ).values(),
      ],
      tokens: emptyTokenUsage(),
    });
  }
}
