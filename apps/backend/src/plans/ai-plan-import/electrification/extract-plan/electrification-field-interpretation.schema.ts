import { z } from 'zod';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';

/** Une décision de lecture porte toujours sur une cellule originale. */
export const electrificationFieldInterpretationSchema = z.strictObject({
  sourceId: z.string().min(1),
  text: z.string(),
  kind: z.enum(['label', 'date']),
  value: z.string().nullable(),
});
export type ElectrificationFieldInterpretation = z.infer<
  typeof electrificationFieldInterpretationSchema
>;
export type ElectrificationFieldRequest =
  | {
      kind: 'label';
      source: ElectrificationDocumentSource;
      labels: readonly string[];
    }
  | {
      kind: 'date';
      source: ElectrificationDocumentSource;
      boundary: 'start' | 'end';
    };
