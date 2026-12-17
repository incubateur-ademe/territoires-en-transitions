import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { AiPlanImportProfileEnum } from '../../models/import-profile';
import { ReadDocument } from '../../pipeline/document/document-page';
import { ImportIssue } from '../../models/import-issue';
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
    valueContext = {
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
    const draft = ElectrificationExtractionRules.adapt(
      response,
      selected.data.sources
    );
    if (!draft.success) return draft;
    return success({
      profile: AiPlanImportProfileEnum.ELECTRIFICATION,
      schemaVersion:
        electrificationExtractionCheckpointSchema.shape.schemaVersion.value,
      engagementInterpretations: valueContext?.engagementInterpretations ?? [],

      catalogueVersion: catalogue.version,
      documentKind: selected.data.documentKind,
      response,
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
