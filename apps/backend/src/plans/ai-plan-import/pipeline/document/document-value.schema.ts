import { z } from 'zod';
import type { DocumentLink } from './document-page';

const interpretedValueSchema = z.strictObject({
  key: z.string().min(1),
  numberId: z.number().int().nonnegative(),
  unit: z.string().min(1).nullable(),
  yearId: z.number().int().nonnegative().nullable(),
  quote: z.string().min(1),
});

/** Le modèle distingue une valeur, une absence déclarée et une incertitude. */
const extractedValuesSchema = z.strictObject({
  status: z.literal('extracted'),
  values: z.array(interpretedValueSchema).min(1).max(100),
});
/** Une réponse qualitative est conservée à l'identique, sans produire de nombre. */
const retainedTextSchema = z.strictObject({
  status: z.literal('retained'),
  values: z.array(interpretedValueSchema).max(0),
  quote: z.string().min(1),
});
const absentValuesSchema = z.strictObject({
  status: z.literal('absent'),
  values: z.array(interpretedValueSchema).max(0),
  quote: z.string().min(1),
});
const unresolvedValuesSchema = z.strictObject({
  status: z.literal('unresolved'),
  values: z.array(interpretedValueSchema).max(0),
});
const valueRejectionSchema = z.strictObject({
  reason: z.enum([
    'approximation',
    'ambiguity',
    'contradiction',
    'source_contradiction',
    'condition',
    'instruction',
  ]),
  quote: z.string().min(1),
});
export type DocumentValueRejection = z.infer<typeof valueRejectionSchema>;

/** Le refus sert au diagnostic ; les absences explicites conservent leur citation. */
export const documentValueResponseSchema = z.discriminatedUnion('status', [
  extractedValuesSchema.extend({ rejection: z.null() }),
  retainedTextSchema.extend({ rejection: z.null() }),
  absentValuesSchema.extend({ rejection: z.null() }),
  unresolvedValuesSchema.extend({ rejection: valueRejectionSchema }),
]);
export type DocumentInterpretedValue = {
  key: string;
  value: number;
  unit: string | null;
  year: number | null;
};

const sourceId = z.string().min(1);
export const documentValueInterpretationSchema = z.discriminatedUnion(
  'status',
  [
    extractedValuesSchema.extend({ sourceId }),
    retainedTextSchema.extend({ sourceId }),
    absentValuesSchema.extend({ sourceId }),
    unresolvedValuesSchema.extend({ sourceId }),
  ]
);
export type DocumentValueInterpretation = z.infer<
  typeof documentValueInterpretationSchema
>;

export type DocumentValueResponse = z.infer<typeof documentValueResponseSchema>;

/** Données de la cellule et contraintes fournies par le profil appelant. */
export type DocumentValueRequest = {
  source: { id: string; text: string; links: DocumentLink[] };
  label: string;
  unit: string | null;
  year: number | null;
} & (
  | {
      kind: 'target';
      keys: string[];
      targets: {
        key: string;
        unit: string;
        year: number;
        ceilingKey: string | null;
        labels: string[];
        units: string[];
      }[];
    }
  | {
      kind: 'observation';
      field: 'resultat' | 'objectif';
      valueType: 'booleen' | 'quantitatif';
      keys: ['valeur'];
    }
);

/** Décisions conservées et demandes de lecture sémantique du document. */
export type DocumentValueContext<
  Request extends DocumentValueRequest = DocumentValueRequest
> = {
  interpretations?: DocumentValueInterpretation[];
  onUnparsedValue?: (request: Request) => void;
};
