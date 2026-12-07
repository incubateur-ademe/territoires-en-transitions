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
import type { DocumentFieldInterpretation } from '../../pipeline/document/document-field.schema';
import { InterpretDocumentField } from '../../pipeline/document/interpret-document-field';
import type { ElectrificationFieldRequest } from './electrification-field-request';
import type { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ExtractElectrificationPlan } from './extract-electrification-plan';

type InterpretationInput = {
  document: ReadDocument;
  catalogue: ElectrificationConfig;
  llm: Pick<LlmService, 'generateStructured'>;
  signal?: AbortSignal;
  valueContext?: ElectrificationValueContext;
};

/** Reconnaît la structure avant les valeurs, puis complète les unités manquantes. */
export class InterpretElectrificationFields {
  static run(input: InterpretationInput) {
    return this.readStages(input, ['section', 'field', 'date']);
  }

  static readUnits(input: InterpretationInput) {
    return this.readStages(input, ['unit']);
  }

  private static async readStages(
    input: InterpretationInput,
    stages: readonly ('section' | 'field' | 'date' | 'unit')[]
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
      const requests = new Map<string, ElectrificationFieldRequest>();
      ExtractElectrificationPlan.run({
        ...input,
        valueContext: {
          ...input.valueContext,
          fieldInterpretations: interpretations,
          onUnparsedField: (request) => {
            const requestStage =
              request.kind === 'label' ? request.role : request.kind;
            if (requestStage !== stage) return;
            const previous = requests.get(request.source.id);
            requests.set(
              request.source.id,
              previous?.kind === 'label' && request.kind === 'label'
                ? {
                    ...request,
                    labels: [
                      ...new Set([...previous.labels, ...request.labels]),
                    ],
                  }
                : request
            );
          },
        },
      });
      for (const request of requests.values()) {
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
