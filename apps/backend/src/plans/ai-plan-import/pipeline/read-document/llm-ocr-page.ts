import { LlmError } from '@tet/backend/utils/llm/llm.errors';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { generatePrompt } from '@tet/backend/utils/llm/prompt-template';
import { Result, success } from '@tet/backend/utils/result.type';
import { OCR_PROMPT } from '../../prompts/ocr.prompt';
import { PageImage } from './render-page-image';

// Une page ordinaire tient dans cette limite. Une seule relance pour les
// tableaux denses, dans le délai de la page, limite les boucles sur une photo.
const OCR_MAX_OUTPUT_TOKENS = 3_500;

export type OcrPageFn = (
  image: PageImage,
  signal?: AbortSignal
) => Promise<Result<string, LlmError>>;

/** Transcription d'une page par le palier OCR ; rien si le fournisseur n'en a pas. */
export const buildLlmOcrPage = (
  llm: Pick<LlmService, 'generateText' | 'capabilities'>
): OcrPageFn | undefined => {
  if (!llm.capabilities.ocr) {
    return undefined;
  }
  return async (image, signal) => {
    const transcribe = (maxOutputTokens: number) =>
      llm.generateText({
        tier: 'ocr',
        prompt: generatePrompt(OCR_PROMPT, {}),
        images: [
          { mimeType: image.mimeType, base64: image.data.toString('base64') },
        ],
        temperature: 0,
        maxOutputTokens,
        signal,
      });
    let result = await transcribe(OCR_MAX_OUTPUT_TOKENS);
    if (
      !result.success &&
      result.error.kind === 'truncated' &&
      !signal?.aborted
    ) {
      result = await transcribe(2 * OCR_MAX_OUTPUT_TOKENS);
    }
    return result.success ? success(result.data.text) : result;
  };
};
