import { collectiviteNatureEnumSchema } from '@tet/domain/collectivites';
import {
  collectivitePcaetObligationValues,
  etapeDemarcheEnCoursValues,
  pcaetStatutPublicValues,
  referentielLabelValues,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { z } from 'zod';

const vueNationaleLabelSchema = z.object({
  referentiel: z.enum(referentielLabelValues),
  etoiles: z.literal([1, 2, 3, 4, 5]),
});

export const vueNationalePcaetLigneSchema = z.object({
  code: z.string(),
  nom: z.string(),
  nature: collectiviteNatureEnumSchema.nullable(),
  region: z.string().nullable(),
  departement: z.string().nullable(),
  population: z.number().nullable(),
  statut: z.enum(pcaetStatutPublicValues),
  etapeDemarche: z.enum(etapeDemarcheEnCoursValues).nullable(),
  obligation: z.enum(collectivitePcaetObligationValues).nullable(),
  dateAdoption: z.string().nullable(),
  dateTransmission: z.string().nullable(),
  porteur: z
    .object({
      code: z.string().nullable(),
      nom: z.string(),
      nature: collectiviteNatureEnumSchema.nullable(),
    })
    .nullable(),
  epciCouvertes: z
    .object({ code: z.string(), nom: z.string() })
    .array()
    .nullable(),
  pcaetId: z.number().nullable(),
  precedent: z
    .object({
      dateAdoption: z.string().nullable(),
      pcaetId: z.number().nullable(),
    })
    .nullable(),
  labels: vueNationaleLabelSchema.array(),
}) satisfies z.ZodType<VueNationalePcaetLigne>;

export const listVueNationaleOutputSchema =
  vueNationalePcaetLigneSchema.array();
