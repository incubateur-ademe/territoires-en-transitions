import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import {
  TokenUsage,
  emptyTokenUsage,
  sumTokenUsage,
} from '@tet/backend/utils/llm/token-usage';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { ReadDocument } from '../../pipeline/document/document-page';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import type {
  DocumentFieldInterpretation,
  DocumentFieldStage,
} from '../../pipeline/document/document-field.schema';
import { DocumentFieldRequests } from '../../pipeline/document/document-field-requests.rules';
import { InterpretDocumentField } from '../../pipeline/document/interpret-document-field';
import type { ElectrificationFieldRequest } from './electrification-field-request';
import type { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ExtractElectrificationPlan } from './extract-electrification-plan';

type InterpretationInput = {
  document: ReadDocument;
  catalogue: ElectrificationConfig;
  llm: Pick<LlmService, 'generateStructured'>;
  signal?: AbortSignal;
  interactive?: boolean;
  valueContext?: ElectrificationValueContext;
};

/** Reconnaît la structure avant les valeurs, puis complète les unités manquantes. */
export class InterpretElectrificationFields {
  static run(input: InterpretationInput) {
    return this.readStages(input, ['section', 'field', 'date']);
  }

  static readRemaining(input: InterpretationInput) {
    return this.readStages(input, ['unit', 'names']);
  }

  private static async readStages(
    input: InterpretationInput,
    stages: readonly DocumentFieldStage[]
  ): Promise<
    Result<
      {
        interpretations: DocumentFieldInterpretation[];
        tokens: TokenUsage;
      },
      ImportIssue[]
    >
  > {
    const interpretations = [
      ...(input.valueContext?.fieldInterpretations ?? []),
    ];
    const tokens: TokenUsage[] = [];
    for (const stage of stages) {
      const requests =
        DocumentFieldRequests.collect<ElectrificationFieldRequest>(
          stage,
          (onUnparsedField) => {
            ExtractElectrificationPlan.run({
              ...input,
              valueContext: {
                ...input.valueContext,
                fieldInterpretations: interpretations,
                onUnparsedField,
              },
            });
          }
        );
      const names = requests.filter((request) => request.kind === 'names');
      if (names.length) {
        const result = await InterpretDocumentField.readNames({
          requests: names,
          llm: input.llm,
          signal: input.signal,
        });
        interpretations.push(...result.interpretations);
        tokens.push(result.tokens);
      }
      for (const request of requests) {
        if (request.kind === 'names') continue;
        const result = await InterpretDocumentField.run({
          request:
            request.kind === 'unit'
              ? {
                  ...request,
                  countUnit: electrificationIndicateursDocument.uniteComptage,
                }
              : request,
          llm: input.llm,
          signal: input.signal,
        });
        input.signal?.throwIfAborted();
        if (
          !result.success &&
          input.interactive &&
          (request.kind === 'unit' || request.kind === 'date')
        ) {
          const source = {
            sourceId: request.source.id,
            text: request.source.text,
            value: null,
          };
          interpretations.push(
            request.kind === 'unit'
              ? { ...source, kind: 'unit' }
              : { ...source, kind: 'date', status: 'unresolved' }
          );
          continue;
        }
        if (!result.success)
          return failure([Errors.issue(result.error, request.source.location)]);
        interpretations.push(result.data.interpretation);
        tokens.push(result.data.tokens);
      }
    }
    return success({
      interpretations,
      tokens: tokens.length ? sumTokenUsage(tokens) : emptyTokenUsage(),
    });
  }
}
