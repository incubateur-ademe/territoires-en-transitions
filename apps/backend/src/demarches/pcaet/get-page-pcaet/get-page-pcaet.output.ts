import {
  demarchePcaetVulnerabiliteNiveauValues,
  pagePcaetStatutValues,
  type PagePcaetApplicable,
  type PagePcaetDiagnostic,
  type PagePcaetEnTete,
} from '@tet/domain/demarches';
import { indicateurPeriodiciteValues } from '@tet/domain/indicateurs';
import { z } from 'zod';

const porteurSchema = z.object({
  code: z.string(),
  nom: z.string(),
});

const lienSchema = z.object({
  id: z.number(),
  titre: z.string(),
  adopteLe: z.string().nullable(),
  porteur: porteurSchema,
});

export const pagePcaetEnTeteSchema = z.object({
  id: z.number(),
  titre: z.string(),
  statut: z.enum(pagePcaetStatutValues),
  lanceLe: z.string().nullable(),
  deposeLe: z.string().nullable(),
  modifieLe: z.string(),
  adopteLe: z.string().nullable(),
  pilotes: z.array(z.object({ nom: z.string() })),
  porteur: porteurSchema,
  territoireCouvert: z.object({
    nbCommunes: z.number(),
    nbEpciCouvertes: z.number(),
  }),
  remplacePar: lienSchema.nullable(),
  historique: z.array(lienSchema),
}) satisfies z.ZodType<PagePcaetEnTete>;

export const pagePcaetApplicableSchema = z.object({
  id: z.number(),
  porteur: porteurSchema,
}) satisfies z.ZodType<PagePcaetApplicable>;

const niveauSchema = z.enum(demarchePcaetVulnerabiliteNiveauValues).nullable();
const periodiciteSchema = z.enum(indicateurPeriodiciteValues);

export const pagePcaetDiagnosticSchema = z.object({
  indicateurs: z.array(
    z.object({
      id: z.number(),
      identifiantReferentiel: z.string(),
      titre: z.string(),
      unite: z.string(),
      precision: z.number(),
      periodicite: periodiciteSchema,
      isApplicable: z.boolean(),
    })
  ),
  valeurs: z.array(
    z.object({
      id: z.number(),
      indicateurId: z.number(),
      dateValeur: z.string(),
      periodicite: periodiciteSchema,
      resultat: z.number().nullable(),
      objectif: z.number().nullable(),
    })
  ),
  vulnerabilite: z.object({
    thematiques: z.array(
      z.object({
        id: z.number(),
        code: z.string().nullable(),
        label: z.string(),
        parentId: z.number().nullable(),
      })
    ),
    lignes: z.array(
      z.object({
        thematiqueId: z.number(),
        niveauMaintenant: niveauSchema,
        niveau2050: niveauSchema,
        niveau2100: niveauSchema,
        objectifs2050: z.string().nullable(),
        objectifs2100: z.string().nullable(),
      })
    ),
  }),
}) satisfies z.ZodType<PagePcaetDiagnostic>;
