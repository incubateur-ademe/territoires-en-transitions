import { z } from 'zod';

export const qualitativeReviewResponseSchema = z.object({
  avis: z.string(),
});

export const tabularReviewResponseSchema =
  qualitativeReviewResponseSchema.extend({
    absencesPilotes: z.array(z.object({ id: z.string(), quote: z.string() })),
  });
