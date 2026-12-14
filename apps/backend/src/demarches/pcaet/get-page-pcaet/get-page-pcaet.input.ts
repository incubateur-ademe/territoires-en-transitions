import { z } from 'zod';

export const getPagePcaetInputSchema = z.object({
  pcaetId: z.number().int().positive(),
});

export type GetPagePcaetInput = z.infer<typeof getPagePcaetInputSchema>;

export const getPcaetApplicableInputSchema = z.object({
  collectiviteCode: z.string().min(1).max(20),
});

export type GetPcaetApplicableInput = z.infer<
  typeof getPcaetApplicableInputSchema
>;
