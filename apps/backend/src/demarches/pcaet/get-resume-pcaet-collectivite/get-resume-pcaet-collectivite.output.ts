import {
  collectivitePcaetObligationValues,
  etapeDemarcheEnCoursValues,
  pcaetStatutPublicValues,
  resumePcaetCouvertureValues,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';
import { z } from 'zod';

export const resumePcaetCollectiviteSchema = z.object({
  statut: z.enum(pcaetStatutPublicValues),
  etapeDemarche: z.enum(etapeDemarcheEnCoursValues).nullable(),
  dateTransmission: z.string().nullable(),
  dateAdoption: z.string().nullable(),
  obligation: z.enum(collectivitePcaetObligationValues).nullable(),
  pcaet: z
    .object({
      id: z.number(),
      titre: z.string(),
      couverture: z.enum(resumePcaetCouvertureValues),
      adopteLe: z.string().nullable(),
      periode: z.object({ debut: z.number(), fin: z.number() }).nullable(),
      porteur: z.object({ code: z.string(), nom: z.string() }),
      pilotes: z.array(z.object({ nom: z.string() })),
      territoireCouvert: z.object({
        nbCommunes: z.number(),
        nbEpciCouvertes: z.number(),
      }),
      nbActions: z.number(),
      partActionsEngagees: z.number().nullable(),
    })
    .nullable(),
  precedent: z
    .object({
      dateAdoption: z.string().nullable(),
      pcaetId: z.number().nullable(),
      porteur: z.object({ code: z.string(), nom: z.string() }).nullable(),
    })
    .nullable(),
}) satisfies z.ZodType<ResumePcaetCollectivite>;
