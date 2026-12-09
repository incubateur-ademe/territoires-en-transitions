import type { ElectrificationDocumentSource } from './electrification-extraction.schema';
import type { DocumentFieldRequest } from '../../pipeline/document/document-field.schema';

export type ElectrificationFieldRequest = DocumentFieldRequest & {
  source: ElectrificationDocumentSource;
};
