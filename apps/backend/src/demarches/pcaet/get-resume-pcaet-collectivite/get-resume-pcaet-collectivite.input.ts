import { z } from 'zod';

export const getResumePcaetCollectiviteInputSchema = z.object({
  collectiviteCode: z.string().min(1).max(20),
});

export type GetResumePcaetCollectiviteInput = z.infer<
  typeof getResumePcaetCollectiviteInputSchema
>;
