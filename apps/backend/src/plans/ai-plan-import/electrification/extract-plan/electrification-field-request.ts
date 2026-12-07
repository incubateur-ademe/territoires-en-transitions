import type { ElectrificationDocumentSource } from './electrification-extraction.schema';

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
