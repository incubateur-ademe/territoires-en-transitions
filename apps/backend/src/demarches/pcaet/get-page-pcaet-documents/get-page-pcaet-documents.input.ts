import { z } from 'zod';

export const getPagePcaetDocumentsInputSchema = z.object({
  pcaetId: z.number().int().positive(),
});

export const getPagePcaetDocumentUrlInputSchema = z.object({
  pcaetId: z.number().int().positive(),
  fichierId: z.number().int().positive(),
});

export type GetPagePcaetDocumentUrlInput = z.infer<
  typeof getPagePcaetDocumentUrlInputSchema
>;
