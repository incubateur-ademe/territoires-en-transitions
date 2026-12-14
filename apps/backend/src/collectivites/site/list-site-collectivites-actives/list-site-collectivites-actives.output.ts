import {
  typeCollectiviteActiveValues,
  type VueNationaleActiveLigne,
} from '@tet/domain/demarches';
import { z } from 'zod';

export const siteCollectiviteActiveSchema = z.object({
  code: z.string(),
  nom: z.string(),
  type: z.enum(typeCollectiviteActiveValues),
  region: z.string().nullable(),
  departement: z.string().nullable(),
  population: z.number().nullable(),
  emprise: z
    .object({
      ouest: z.number(),
      sud: z.number(),
      est: z.number(),
      nord: z.number(),
    })
    .nullable(),
}) satisfies z.ZodType<VueNationaleActiveLigne>;

export const listSiteCollectivitesActivesOutputSchema =
  siteCollectiviteActiveSchema.array();
