import { z } from 'zod';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';

export const electrificationDateInterpretationSchema = z
  .strictObject({
    status: z.enum(['extracted', 'absent', 'unresolved']),
    // Citation de la date, de la cellule entière pour une absence, ou null en cas d'incertitude.
    value: z.string().min(1).nullable(),
  })
  .refine(
    ({ status, value }) => (status === 'unresolved') === (value === null)
  );

export const electrificationUnitInterpretationSchema = z.strictObject({
  // Une unité peut comporter plusieurs mots.
  value: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\r\n]+$/)
    .nullable(),
  quote: z.string(),
});

/** Une décision de lecture porte toujours sur une cellule originale. */
export const electrificationFieldInterpretationSchema = z.discriminatedUnion(
  'kind',
  [
    z.strictObject({
      sourceId: z.string().min(1),
      text: z.string(),
      kind: z.literal('label'),
      value: z.string().nullable(),
    }),
    electrificationUnitInterpretationSchema.omit({ quote: true }).extend({
      sourceId: z.string().min(1),
      text: z.string(),
      kind: z.literal('unit'),
    }),
    electrificationDateInterpretationSchema.safeExtend({
      sourceId: z.string().min(1),
      text: z.string(),
      kind: z.literal('date'),
    }),
  ]
);
export type ElectrificationFieldInterpretation = z.infer<
  typeof electrificationFieldInterpretationSchema
>;
export type ElectrificationFieldRequest =
  | {
      kind: 'label';
      role: 'section' | 'field';
      source: ElectrificationDocumentSource;
      labels: readonly string[];
    }
  | {
      kind: 'date';
      source: ElectrificationDocumentSource;
      boundary: 'start' | 'end';
    }
  | { kind: 'unit'; source: ElectrificationDocumentSource };
