import { documentCorrectionSchema } from '../../models/document-corrections';
import { tokenUsageSchema } from '@tet/backend/utils/llm/token-usage';
import { electrificationImportDocumentKindSchema } from '@tet/domain/plans';
import { z } from 'zod';
import { DocumentFieldInterpretationRules } from '../../pipeline/document/document-field-interpretation.rules';
import { DocumentValueInterpretationRules } from '../../pipeline/document/document-value-interpretation.rules';
import { documentValueInterpretationSchema } from '../../pipeline/document/document-value.schema';
import { AiPlanImportProfileEnum } from '../../models/import-profile';
import { importReportSchema } from '../../models/import-report';
import {
  electrificationDocumentSourceSchema,
  electrificationExtractionResponseSchema,
} from './electrification-extraction.schema';
import { electrificationEngagementInterpretationSchema } from './electrification-engagement-interpretation.schema';
import { electrificationExtractionErrors } from './electrification-extraction.errors';
import { documentFieldInterpretationSchema } from '../../pipeline/document/document-field.schema';

const warningsSchema = z
  .array(importReportSchema.shape.issues.element)
  .refine((issues) => issues.every(({ kind }) => kind === 'warning'));

/** Brouillon documentaire seulement. La reprise résout à nouveau les objets TeT. */
export const electrificationExtractionCheckpointSchema = z
  .strictObject({
    profile: z.literal(AiPlanImportProfileEnum.ELECTRIFICATION),
    // Version du contrat persisté, indépendante des formats documentaires acceptés.
    // Après la première mise en production, incrémenter si la structure ou le
    // sens des données rend la reprise des checkpoints existants incompatible.
    schemaVersion: z.literal(2),
    catalogueVersion: z.string().min(1),
    documentKind: electrificationImportDocumentKindSchema,
    response: electrificationExtractionResponseSchema,
    sources: z.array(electrificationDocumentSourceSchema).min(1),
    interpretations: z.array(documentValueInterpretationSchema),
    fieldInterpretations: z.array(documentFieldInterpretationSchema),
    warnings: warningsSchema,
    engagementInterpretations: z.array(
      electrificationEngagementInterpretationSchema
    ),
    // Les candidats contiennent les cibles calculées côté serveur. Le navigateur
    // ne soumet qu'un code, jamais des valeurs chiffrées ou une référence TeT.
    review: z
      .strictObject({
        items: z.array(documentCorrectionSchema).min(1),
        candidates: z.array(
          electrificationExtractionResponseSchema.shape.engagements.element.extend(
            {
              warnings: warningsSchema,
              interpretation: documentValueInterpretationSchema.optional(),
            }
          )
        ),
      })
      .optional(),
    tokens: tokenUsageSchema,
  })
  .refine(
    ({
      sources,
      documentKind,
      interpretations,
      fieldInterpretations,
      engagementInterpretations,
      response,
      review,
    }) => {
      return (
        DocumentValueInterpretationRules.hasValidSources({
          interpretations,
          sources,
          isObservation: (id) =>
            sources.some(
              (source) => source.id === id && source.section === 'B'
            ),
        }) &&
        (review?.candidates.every(
          ({ interpretation }) =>
            !interpretation ||
            DocumentValueInterpretationRules.hasValidSources({
              interpretations: [interpretation],
              sources,
            })
        ) ??
          true) &&
        DocumentFieldInterpretationRules.hasValidSources({
          interpretations: fieldInterpretations,
          sources,
          documentKind,
        }) &&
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
          if (
            interpretation.status !== 'unresolved' &&
            interpretation.status !== 'retained'
          )
            return true;
          const source = sources.find(
            ({ id }) => id === interpretation.sourceId
          );
          return (
            source &&
            (interpretation.status === 'unresolved'
              ? response.engagements.some(({ cibles, description }) =>
                  cibles.length
                    ? cibles.some((cible) => cible.source === source.id) &&
                      cibles.every(({ valeur }) => valeur === null)
                    : description === source.text.trim()
                )
              : response.engagements.some(
                  ({ cibles, description }) =>
                    !cibles.length && description === source.text.trim()
                ))
          );
        })
      );
    },
    electrificationExtractionErrors.INVALID_INTERPRETATION_SOURCE.message
  );
export type ElectrificationExtractionCheckpoint = z.infer<
  typeof electrificationExtractionCheckpointSchema
>;
