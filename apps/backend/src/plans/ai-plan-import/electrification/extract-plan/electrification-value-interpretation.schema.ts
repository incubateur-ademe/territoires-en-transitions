import type {
  DocumentValueInterpretation,
  DocumentValueRequest,
} from '../../pipeline/document/document-value.schema';
import type { ImportIssue } from '../../models/import-issue';
import type { DocumentFieldInterpretation } from '../../pipeline/document/document-field.schema';
import type { ElectrificationFieldRequest } from './electrification-field-request';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';
import type {
  ElectrificationEngagementInterpretation,
  ElectrificationEngagementMatchRequest,
} from './electrification-engagement-interpretation.schema';

export type ElectrificationValueRequest = DocumentValueRequest & {
  source: ElectrificationDocumentSource;
};

/** Contexte de lecture du document et de conservation des décisions de rapprochement. */
export type ElectrificationValueContext = {
  onWarning?: (issue: ImportIssue) => void;
  fieldInterpretations?: DocumentFieldInterpretation[];
  onUnparsedField?: (request: ElectrificationFieldRequest) => void;
  engagementInterpretations?: ElectrificationEngagementInterpretation[];
  onUnmatchedEngagement?: (
    request: ElectrificationEngagementMatchRequest
  ) => void;
  interpretations?: DocumentValueInterpretation[];
  onUnparsedValue?: (request: ElectrificationValueRequest) => void;
};
