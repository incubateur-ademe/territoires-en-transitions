import type { PagePcaetProgramme } from '@tet/domain/demarches';
import {
  planStatusValues,
  prioriteEnumValues,
  statutEnumValues,
} from '@tet/domain/plans';
import { z } from 'zod';

const ficheSchema = z.object({
  id: z.number(),
  titre: z.string().nullable(),
  priorite: z.enum(prioriteEnumValues).nullable(),
  statut: z.enum(statutEnumValues).nullable(),
  dateDebut: z.string().nullable(),
  dateFin: z.string().nullable(),
  pilotes: z.array(z.object({ nom: z.string() })),
  modifieLe: z.string(),
  jauge: z.number(),
  jaugeModifieeLe: z.string().nullable(),
});

export const pagePcaetProgrammeSchema = z.object({
  plans: z.array(
    z.object({
      id: z.number(),
      nom: z.string().nullable(),
      status: z.enum(planStatusValues),
      nbFiches: z.number(),
      fiches: z.array(ficheSchema),
      axes: z.array(
        z.object({
          id: z.number(),
          nom: z.string().nullable(),
          depth: z.number(),
          fiches: z.array(ficheSchema),
        })
      ),
    })
  ),
}) satisfies z.ZodType<PagePcaetProgramme>;
