import { SEGMENTATIONS } from '@tet/domain/indicateurs';
import { z } from 'zod';

export const getIndicateurTotalsInputSchema = z
  .object({
    collectiviteId: z
      .int()
      .positive()
      .describe('Identifiant de la collectivité'),
    indicateurId: z
      .int()
      .positive()
      .describe("Identifiant de l'indicateur parent"),
    segmentation: z
      .enum(SEGMENTATIONS)
      .optional()
      .describe(
        'Segmentation des sous-indicateurs directs à additionner ; par défaut la première segmentation du parent'
      ),
  })
  .describe("Totaux des sous-indicateurs d'un indicateur parent");

export type GetIndicateurTotalsInput = z.infer<
  typeof getIndicateurTotalsInputSchema
>;
