import { extractedActionSchema } from '@tet/backend/plans/ai-plan-import/models/extracted-action';
import { z } from 'zod';

export const planRestructurationStatusValues = [
  'en_file',
  'proposee',
  'a_relire',
  'appliquee',
  'ecartee',
  'echec',
  'annulee',
] as const;

export const planRestructurationMotifValues = [
  'plan_touche',
  'sans_demarche',
  'sans_document',
  'format_non_lu',
  'document_trop_gros',
  'lecture_impossible',
  'erreur_modele',
  'erreur_application',
  'seuil_non_atteint',
] as const;

export type PlanRestructurationStatus =
  (typeof planRestructurationStatusValues)[number];
export type PlanRestructurationMotif =
  (typeof planRestructurationMotifValues)[number];

export const planDocumentOriginValues = [
  'case_programme',
  'case_global',
  'additionnel_programme',
  'additionnel_tableur',
  'additionnel_pcaet',
] as const;
export type PlanDocumentOrigin = (typeof planDocumentOriginValues)[number];

export const ficheMatchKindValues = [
  'numero',
  'titre_exact',
  'titre_proche',
  'ambigu',
  'aucun',
] as const;
export type FicheMatchKind = (typeof ficheMatchKindValues)[number];

export const propositionFicheSchema = z.object({
  ficheId: z.number().int(),
  match: z.enum(ficheMatchKindValues),
  /** Index dans `actions`. */
  actionIndex: z.number().int().nullable(),
  /** Vide : la fiche reste à la racine. */
  axisPath: z.array(z.string()),
  /** Titre numéroté ; null : inchangé. */
  titre: z.string().nullable(),
  enrich: z.boolean(),
});
export type PropositionFiche = z.infer<typeof propositionFicheSchema>;

export const planRestructurationPropositionSchema = z.object({
  version: z.literal(1),
  document: z.object({
    origin: z.enum(planDocumentOriginValues),
    fichierId: z.number().int(),
    filename: z.string(),
  }),
  /** Brouillon après normalizeExtractedActions. */
  actions: z.array(extractedActionSchema),
  /** Numéro de chaque action, lu avant normalisation ; absent des lignes anciennes. */
  numeros: z.array(z.string().nullable()).optional(),
  fiches: z.array(propositionFicheSchema),
  stats: z.object({
    fiches: z.number().int(),
    rapprochees: z.number().int(),
    actionsSansFiche: z.number().int(),
    coverage: z.number(),
  }),
});
export type PlanRestructurationProposition = z.infer<
  typeof planRestructurationPropositionSchema
>;

export const avantFicheSchema = z.object({
  ficheId: z.number().int(),
  titre: z.string().nullable(),
  axeIds: z.array(z.number().int()),
  /** Clés de UpdateFicheInput écrites. */
  filledFields: z.array(z.string()),
  /** null : pas de ligne avant. */
  secteurs: z
    .object({
      origine: z.string(),
      secteurs: z.array(z.string()),
      methode: z.string().nullable().optional(),
      justification: z.string().nullable().optional(),
      reponseCommuns: z.unknown().optional(),
    })
    .nullable(),
  secteursEcrits: z.boolean(),
  /** Valeur d'avant des champs simples écrits ; absent des lignes anciennes. */
  valeursAvant: z.record(z.string(), z.unknown()).optional(),
  /** Jauge avant, posée quand l'enrichissement écrit le statut. */
  jauge: z.number().int().nullable().optional(),
});
export type AvantFiche = z.infer<typeof avantFicheSchema>;

export const structureAppliqueeSchema = z.object({
  axes: z.array(z.object({ id: z.number().int(), path: z.array(z.string()) })),
});
export type StructureAppliquee = z.infer<typeof structureAppliqueeSchema>;
