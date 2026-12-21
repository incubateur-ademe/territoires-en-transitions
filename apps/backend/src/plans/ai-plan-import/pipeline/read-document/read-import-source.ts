import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { Result } from '@tet/backend/utils/result.type';
import { AI_PLAN_IMPORT_MAX_OCR_PAGES } from '../../ai-plan-import.constants';
import { ReadDocument } from '../document/document-page';
import type { PdfReader } from './read-pdf';
import { buildLlmOcrPage } from './llm-ocr-page';
import { ReadDocumentError, readDocument } from './read-document';

/** Lecture d'un document source : OCR par le palier du modèle, plafonné comme l'import. */
export const readImportSource = (
  llm: Pick<LlmService, 'generateText' | 'capabilities'>,
  source: { buffer: Buffer; mimeType: string },
  pdfReader?: PdfReader
): Promise<Result<ReadDocument, ReadDocumentError>> => {
  const ocrPage = buildLlmOcrPage(llm);
  return readDocument(source, {
    pdfReader,
    ocr: ocrPage
      ? { ocrPage, policy: { maxOcrPages: AI_PLAN_IMPORT_MAX_OCR_PAGES } }
      : undefined,
  });
};
