import { tokenUsageSchema } from '@tet/backend/utils/llm/token-usage';
import { z } from 'zod';
import { AiPlanImportProfileEnum } from '../../models/import-profile';
import { importReportSchema } from '../../models/import-report';
import { ElectrificationDocumentValues } from './electrification-document-values.rules';
import {
  electrificationDocumentSourceSchema,
  electrificationExtractionResponseSchema,
} from './electrification-extraction.schema';
import { electrificationValueInterpretationSchema } from './electrification-value-interpretation.schema';
import { ElectrificationValueInterpretationRules } from './electrification-value-interpretation.rules';
import { electrificationEngagementInterpretationSchema } from './electrification-engagement-interpretation.schema';
import { electrificationExtractionErrors } from './electrification-extraction.errors';
import { electrificationFieldInterpretationSchema } from './electrification-field-interpretation.schema';

/** Brouillon documentaire seulement. La reprise résout à nouveau les objets TeT. */
export const electrificationExtractionCheckpointSchema = z
  .strictObject({
    profile: z.literal(AiPlanImportProfileEnum.ELECTRIFICATION),
    // Version du contrat persisté, indépendante des formats Word acceptés.
    // Après la première mise en production, incrémenter si la structure ou le
    // sens des données rend la reprise des checkpoints existants incompatible.
    schemaVersion: z.literal(2),
    catalogueVersion: z.string().min(1),
    documentKind: z.literal('docx'),
    response: electrificationExtractionResponseSchema,
    sources: z.array(electrificationDocumentSourceSchema).min(1),
    interpretations: z.array(electrificationValueInterpretationSchema),
    fieldInterpretations: z.array(electrificationFieldInterpretationSchema),
    warnings: z
      .array(importReportSchema.shape.issues.element)
      .refine((issues) => issues.every(({ kind }) => kind === 'warning')),
    engagementInterpretations: z.array(
      electrificationEngagementInterpretationSchema
    ),
    tokens: tokenUsageSchema,
  })
  .refine(
    ({
      sources,
      interpretations,
      fieldInterpretations,
      engagementInterpretations,
      response,
    }) => {
      const ids = interpretations.map(({ sourceId }) => sourceId);
      return (
        new Set(ids).size === ids.length &&
        new Set(fieldInterpretations.map(({ sourceId }) => sourceId)).size ===
          fieldInterpretations.length &&
        fieldInterpretations.every(
          (interpretation) =>
            sources.some(
              (source) =>
                source.id === interpretation.sourceId &&
                source.text === interpretation.text
            ) &&
            (interpretation.kind !== 'date' ||
              interpretation.status !== 'absent' ||
              (interpretation.value !== null &&
                ElectrificationDocumentValues.hasAbsenceEvidence(
                  interpretation.text,
                  interpretation.value
                )))
        ) &&
        new Set(engagementInterpretations.map(({ sourceId }) => sourceId))
          .size === engagementInterpretations.length &&
        engagementInterpretations.every(
          ({ sourceId, quote, code, match }) =>
            code !== null &&
            match !== 'unresolved' &&
            sources.some(({ id, text }) => id === sourceId && text === quote) &&
            response.engagements.some(
              (engagement) =>
                engagement.source === sourceId && engagement.code === code
            )
        ) &&
        interpretations.every((interpretation) => {
          const source = sources.find(
            ({ id }) => id === interpretation.sourceId
          );
          return (
            source &&
            (interpretation.status === 'unresolved'
              ? interpretation.values.length === 0 &&
                response.engagements.some(({ cibles, description }) =>
                  cibles.length
                    ? cibles.some((cible) => cible.source === source.id) &&
                      cibles.every(({ valeur }) => valeur === null)
                    : description === source.text.trim()
                )
              : ElectrificationValueInterpretationRules.hasEvidence(
                  source.text,
                  interpretation
                ) &&
                (interpretation.status !== 'retained' ||
                  response.engagements.some(
                    ({ cibles, description }) =>
                      !cibles.length && description === source.text.trim()
                  )))
          );
        })
      );
    },
    electrificationExtractionErrors.INVALID_INTERPRETATION_SOURCE.message
  );
export type ElectrificationExtractionCheckpoint = z.infer<
  typeof electrificationExtractionCheckpointSchema
>;
