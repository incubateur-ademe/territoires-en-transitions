import { z } from 'zod';
import type { DateBoundary } from './document-dates.rules';
import type { DocumentLink } from './document-page';

export const documentDateInterpretationSchema = z
  .strictObject({
    status: z.enum(['extracted', 'absent', 'unresolved']),
    // Citation de la date, de la cellule entière pour une absence, ou null en cas d'incertitude.
    value: z.string().min(1).nullable(),
  })
  .refine(
    ({ status, value }) => (status === 'unresolved') === (value === null)
  );

// Les checkpoints déjà en attente peuvent contenir une unité déduite du titre.
const documentUnitInterpretationSchema = z.strictObject({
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

export const documentNameSchema = z.strictObject({
  quote: z.string().trim().min(1),
  status: z.enum(['name', 'person', 'absent', 'unresolved']),
});
export type DocumentName = z.infer<typeof documentNameSchema>;

/** Une décision de lecture porte toujours sur une cellule originale. */
export const documentFieldInterpretationSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    sourceId: z.string().min(1),
    text: z.string(),
    kind: z.literal('label'),
    value: z.string().nullable(),
  }),
  z.strictObject({
    sourceId: z.string().min(1),
    text: z.string(),
    kind: z.literal('names'),
    items: z.array(documentNameSchema).nullable(),
  }),
  documentUnitInterpretationSchema.omit({ quote: true }).extend({
    sourceId: z.string().min(1),
    text: z.string(),
    kind: z.literal('unit'),
  }),
  documentDateInterpretationSchema.safeExtend({
    sourceId: z.string().min(1),
    text: z.string(),
    kind: z.literal('date'),
  }),
]);
export type DocumentFieldInterpretation = z.infer<
  typeof documentFieldInterpretationSchema
>;

export type DocumentFieldRequest = {
  source: { id: string; text: string; links: DocumentLink[] };
} & (
  | { kind: 'label'; role: 'section' | 'field'; labels: readonly string[] }
  | { kind: 'date'; boundary: DateBoundary }
  | { kind: 'names'; field: string; groups: string[]; separatePersons: boolean }
);

export type DocumentFieldStage =
  | Extract<DocumentFieldRequest, { kind: 'label' }>['role']
  | Exclude<DocumentFieldRequest['kind'], 'label'>;

/** Décisions conservées et demandes de lecture des champs du document. */
export type DocumentFieldContext<
  Request extends DocumentFieldRequest = DocumentFieldRequest
> = {
  fieldInterpretations?: DocumentFieldInterpretation[];
  onUnparsedField?: (request: Request) => void;
};
