import { z } from 'zod';

export const updateSousActionsOrdreInputSchema = z.object({
  ficheId: z.number().int().positive(),
  sousActionIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(500)
    .describe(
      "Les sous-actions dans l'ordre d'affichage voulu, de haut en bas"
    ),
});

export type UpdateSousActionsOrdreInput = z.infer<
  typeof updateSousActionsOrdreInputSchema
>;
