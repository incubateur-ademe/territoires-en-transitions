import type { ElectrificationIssue } from '../electrification-issue';
import type {
  ElectrificationFieldInterpretation,
  ElectrificationFieldRequest,
} from './electrification-field-interpretation.schema';
import { z } from 'zod';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';
import type {
  ElectrificationEngagementInterpretation,
  ElectrificationEngagementMatchRequest,
} from './electrification-engagement-interpretation.schema';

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
    'condition',
    'instruction',
  ]),
  quote: z.string().min(1),
});
export type ElectrificationValueRejection = z.infer<
  typeof valueRejectionSchema
>;

/** Le refus sert au diagnostic ; les absences explicites conservent leur citation. */
export const electrificationValueResponseSchema = z.discriminatedUnion(
  'status',
  [
    extractedValuesSchema.extend({ rejection: z.null() }),
    retainedTextSchema.extend({ rejection: z.null() }),
    absentValuesSchema.extend({ rejection: z.null() }),
    unresolvedValuesSchema.extend({ rejection: valueRejectionSchema }),
  ]
);
export type ElectrificationInterpretedValue = {
  key: string;
  value: number;
  unit: string | null;
  year: number | null;
};

const sourceId = z.string().min(1);
export const electrificationValueInterpretationSchema = z.discriminatedUnion(
  'status',
  [
    extractedValuesSchema.extend({ sourceId }),
    retainedTextSchema.extend({ sourceId }),
    absentValuesSchema.extend({ sourceId }),
    unresolvedValuesSchema.extend({ sourceId }),
  ]
);
export type ElectrificationValueInterpretation = z.infer<
  typeof electrificationValueInterpretationSchema
>;

export type ElectrificationValueRequest = {
  source: ElectrificationDocumentSource;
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
      valueType: 'booleen' | 'quantitatif';
      keys: ['valeur'];
    }
);

/** Contexte de lecture du document et de conservation des décisions de rapprochement. */
export type ElectrificationValueContext = {
  onWarning?: (issue: ElectrificationIssue) => void;
  fieldInterpretations?: ElectrificationFieldInterpretation[];
  onUnparsedField?: (request: ElectrificationFieldRequest) => void;
  engagementInterpretations?: ElectrificationEngagementInterpretation[];
  onUnmatchedEngagement?: (
    request: ElectrificationEngagementMatchRequest
  ) => void;
  interpretations?: ElectrificationValueInterpretation[];
  onUnparsedValue?: (request: ElectrificationValueRequest) => void;
};
