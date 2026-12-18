import { z } from 'zod';
import {
  AI_PLAN_IMPORT_DOCUMENT_FORMATS,
  AiPlanImportDocumentKind,
} from '../../ai-plan-import-document-formats.config';

/** Contrat documentaire commun à l'admission, l'extraction et la reprise. */
export const electrificationImportDocumentKindSchema = z.enum([
  'docx',
  'pdf',
] as const satisfies readonly AiPlanImportDocumentKind[]);

export type ElectrificationImportDocumentKind = z.infer<
  typeof electrificationImportDocumentKindSchema
>;

export class ElectrificationImportFormatRules {
  private static readonly formats =
    electrificationImportDocumentKindSchema.options.map(
      (kind) => AI_PLAN_IMPORT_DOCUMENT_FORMATS[kind]
    );

  static readonly extensions = this.formats.map(({ extension }) => extension);

  static readonly label = new Intl.ListFormat('fr', {
    type: 'disjunction',
  }).format(this.formats.map(({ label }) => label));

  static isMimeTypeSupported(mimeType: string): boolean {
    return this.formats.some((format) =>
      format.mimeTypes.some(
        (supportedMimeType) => supportedMimeType === mimeType
      )
    );
  }
}
