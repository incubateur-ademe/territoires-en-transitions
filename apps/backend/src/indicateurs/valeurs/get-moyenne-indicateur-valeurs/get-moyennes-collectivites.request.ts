import { z } from 'zod';
import { getMoyenneCollectivitesRequestSchema } from './get-moyenne-collectivites.request';

export const MAX_INDICATEUR_IDS = 200;

export const getMoyennesCollectivitesRequestSchema =
  getMoyenneCollectivitesRequestSchema
    .omit({ indicateurId: true })
    .extend({
      indicateurIds: z
        .array(z.coerce.number().int())
        .min(1)
        .max(MAX_INDICATEUR_IDS)
        .describe('Identifiants des indicateurs'),
    })
    .describe(
      'Donne la moyenne par date de plusieurs indicateurs pour les collectivités de même type'
    );

export type GetMoyennesCollectivitesRequest = z.infer<
  typeof getMoyennesCollectivitesRequestSchema
>;
