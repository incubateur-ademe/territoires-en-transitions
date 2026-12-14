import { z } from 'zod';

export const getSiteContourCollectiviteInputSchema = z.object({
  code: z.string().min(1).max(9),
});

export type GetSiteContourCollectiviteInput = z.infer<
  typeof getSiteContourCollectiviteInputSchema
>;
