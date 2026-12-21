/**
 * Métadonnées partagées par le formulaire, l'admission et les lecteurs.
 * Le premier MIME est canonique (détection et stockage), les suivants sont
 * des alias acceptés à la lecture. Le contenu reste contrôlé à l'admission.
 */
export const AI_PLAN_IMPORT_DOCUMENT_FORMATS = {
  pdf: {
    extension: '.pdf',
    mimeTypes: ['application/pdf'],
    label: 'PDF',
  },
  docx: {
    extension: '.docx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    label: 'Word (.docx)',
  },
  csv: {
    extension: '.csv',
    mimeTypes: ['text/csv', 'application/csv'],
    label: 'CSV',
  },
  xlsx: {
    extension: '.xlsx',
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ],
    label: 'Excel (.xlsx)',
  },
} as const;

export type AiPlanImportDocumentKind =
  keyof typeof AI_PLAN_IMPORT_DOCUMENT_FORMATS;

export type AiPlanImportSourceMimeType =
  (typeof AI_PLAN_IMPORT_DOCUMENT_FORMATS)[AiPlanImportDocumentKind]['mimeTypes'][0];
