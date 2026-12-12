/** Métadonnées partagées par le formulaire, l'admission et les lecteurs. */
export const AI_PLAN_IMPORT_DOCUMENT_FORMATS = {
  pdf: {
    extension: '.pdf',
    mimeType: 'application/pdf',
    label: 'PDF',
  },
  docx: {
    extension: '.docx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Word (.docx)',
  },
  csv: {
    extension: '.csv',
    mimeType: 'text/csv',
    label: 'CSV',
  },
  xlsx: {
    extension: '.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    label: 'Excel (.xlsx)',
  },
} as const;

export type AiPlanImportDocumentKind =
  keyof typeof AI_PLAN_IMPORT_DOCUMENT_FORMATS;

export type AiPlanImportSourceMimeType =
  (typeof AI_PLAN_IMPORT_DOCUMENT_FORMATS)[AiPlanImportDocumentKind]['mimeType'];
