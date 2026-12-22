import { z } from 'zod';

export const listCollectivitesWithoutOtherAdminInputSchema = z.object({
  userId: z.uuid(),
});

export type ListCollectivitesWithoutOtherAdminInput = z.infer<
  typeof listCollectivitesWithoutOtherAdminInputSchema
>;
