import { z } from 'zod';

export const cartographieInputSchema = z.object({
  collectiviteId: z.number().int().positive(),
});

export const cartographieCibleInputSchema = cartographieInputSchema.extend({
  collectiviteCibleId: z.number().int().positive(),
});

export type CartographieInput = z.infer<typeof cartographieInputSchema>;
export type CartographieCibleInput = z.infer<
  typeof cartographieCibleInputSchema
>;
