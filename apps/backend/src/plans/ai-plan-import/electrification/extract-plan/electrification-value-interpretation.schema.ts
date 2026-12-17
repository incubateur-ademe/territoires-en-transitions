import type { ElectrificationImportDocumentKind } from '@tet/domain/plans';
import type {
  DocumentValueContext,
  DocumentValueRequest,
} from '../../pipeline/document/document-value.schema';
import type { ImportIssue } from '../../models/import-issue';
import type { DocumentFieldContext } from '../../pipeline/document/document-field.schema';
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
export type ElectrificationValueContext =
  DocumentValueContext<ElectrificationValueRequest> &
    DocumentFieldContext<ElectrificationFieldRequest> & {
      documentKind?: ElectrificationImportDocumentKind;
      onWarning?: (issue: ImportIssue) => void;
      engagementInterpretations?: ElectrificationEngagementInterpretation[];
      onUnmatchedEngagement?: (
        request: ElectrificationEngagementMatchRequest
      ) => void;
    };
