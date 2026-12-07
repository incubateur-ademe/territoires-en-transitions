import type { DocumentValueInterpretation } from '../../pipeline/document/document-value.schema';
import type { ElectrificationIssue } from '../electrification-issue';
import type {
  ElectrificationFieldInterpretation,
  ElectrificationFieldRequest,
} from './electrification-field-interpretation.schema';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';
import type {
  ElectrificationEngagementInterpretation,
  ElectrificationEngagementMatchRequest,
} from './electrification-engagement-interpretation.schema';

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
  interpretations?: DocumentValueInterpretation[];
  onUnparsedValue?: (request: ElectrificationValueRequest) => void;
};
