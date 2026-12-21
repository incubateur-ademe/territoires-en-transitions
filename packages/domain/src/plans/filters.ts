import { z } from 'zod';
import { modifiedSinceSchema } from '../utils/modified-since.enum';
import { cibleEnumSchema } from './fiches/cible.enum.schema';
import { prioriteEnumSchema } from './fiches/priorite.enum.schema';
import { secteurReglementaireEnumValues } from './fiches/secteur-reglementaire.enum.schema';
import { statutEnumSchema } from './fiches/statut.enum.schema';

export const typePeriodeEnumValues = [
  'creation',
  'modification',
  'debut',
  'fin',
] as const;
export type TypePeriodeEnum = (typeof typePeriodeEnumValues)[number];

export const typePeriodeEnumSchema = z.enum(typePeriodeEnumValues);

export const notesOptionValues = [
  'WITH',
  'WITHOUT',
  'WITH_RECENT',
  'WITHOUT_RECENT',
] as const;

export type NotesOption = (typeof notesOptionValues)[number];

// Sans le `.refine()` : Zod 4.6 interdit `.pick()`/`.omit()` sur un objet raffiné.
export const listFichesRequestFiltersObjectSchema = z.object({
  noPilote: z.coerce
    .boolean()
    .optional()
    .describe(`Aucun utilisateur ou personne pilote n'est associé à l'action`),
  hasBudgetPrevisionnel: z.coerce
    .boolean()
    .optional()
    .describe(`A un budget prévisionnel`),
  hasIndicateurLies: z.coerce
    .boolean()
    .optional()
    .describe(`A indicateur(s) associé(s)`),
  indicateurIds: z.array(z.coerce.number()).optional(),
  hasMesuresLiees: z.coerce
    .boolean()
    .optional()
    .describe(`A mesure(s) des référentiels associée(s)`),
  hasDocumentsLies: z.coerce
    .boolean()
    .optional()
    .describe(`A des document(s) associé(s)`),
  hasBudget: z.coerce.boolean().optional().describe(`A un budget renseigné`),
  doesBelongToSeveralPlans: z.coerce
    .boolean()
    .optional()
    .describe(`Actions mutualisées dans plusieurs plans`),
  hasDateDeFinPrevisionnelle: z.coerce
    .boolean()
    .optional()
    .describe(`A une date de fin prévisionnelle`),
  ameliorationContinue: z.coerce
    .boolean()
    .optional()
    .describe(`Est en amélioration continue`),
  restreint: z.coerce.boolean().optional().describe(`Action en mode privé`),
  noServicePilote: z.coerce
    .boolean()
    .optional()
    .describe(`Aucune direction ou service pilote n'est associée à l'action`),
  sharedWithCollectivites: z
    .boolean()
    .optional()
    .describe(`Action mutualisée avec d'autres collectivités`),
  noStatut: z.coerce.boolean().optional().describe(`Aucun statut`),
  enCoursSansAvancement: z.coerce
    .boolean()
    .optional()
    .describe(`Action En cours dont la jauge est à 0 %`),
  notModifiedForOverAYear: z.coerce
    .boolean()
    .optional()
    .describe(`Action non modifiée depuis plus d'un an`),
  noTag: z.coerce.boolean().optional().describe(`Aucun tag personnalisés`),
  statuts: z
    .array(statutEnumSchema)
    .optional()
    .describe('Liste des statuts séparés par des virgules'),

  noPriorite: z.coerce.boolean().optional().describe(`Aucune priorité`),
  priorites: z
    .array(prioriteEnumSchema)
    .optional()
    .describe('Liste des priorités séparés par des virgules'),
  cibles: z
    .array(cibleEnumSchema)
    .optional()
    .describe('Liste des cibles séparées par des virgules'),
  secteursReglementaires: z
    .array(z.enum(secteurReglementaireEnumValues))
    .optional()
    .describe('Liste des secteurs réglementaires séparés par des virgules'),

  notes: z
    .enum(notesOptionValues)
    .optional()
    .describe(
      `A une note (WITH), n'a pas de note (WITHOUT), a une note récente < 1 an (WITH_RECENT), ou pas de note récente > 1 an (WITHOUT_RECENT)`
    ),
  anneesNotes: z
    .array(z.coerce.string())
    .optional()
    .describe('Années des notes séparées par des virgules'),

  ficheIds: z
    .array(z.coerce.number())
    .optional()
    .describe('Liste des identifiants des fiches séparés par des virgules'),
  partenaireIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de tags de partenaires séparés par des virgules'
    ),
  financeurIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de tags de financeur séparés par des virgules'
    ),
  noThematique: z.coerce.boolean().optional().describe(`Aucune thématique`),
  thematiqueIds: z
    .array(z.coerce.number())
    .optional()
    .describe('Liste des identifiants de thématiques séparés par des virgules'),
  sousThematiqueIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de sous-thématiques séparés par des virgules'
    ),
  personnePiloteIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de tags des personnes pilote séparées par des virgules'
    ),
  utilisateurPiloteIds: z
    .array(z.string())
    .optional()
    .describe(
      'Liste des identifiants des utilisateurs pilote séparées par des virgules'
    ),
  libreTagsIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants des tags libres séparées par des virgules'
    ),
  instanceGouvernanceIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      "Liste des identifiants de tags de l'instance de gouvernance séparés par des virgules"
    ),

  noReferent: z.coerce.boolean().optional(),
  personneReferenteIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de tags des personnes pilote séparées par des virgules'
    ),
  utilisateurReferentIds: z
    .array(z.string())
    .optional()
    .describe(
      'Liste des identifiants des utilisateurs pilote séparées par des virgules'
    ),
  servicePiloteIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants de tags de services séparés par des virgules'
    ),
  structurePiloteIds: z
    .array(z.coerce.number())
    .optional()
    .describe('Liste des identifiants de structure séparés par des virgules'),

  noPlan: z.coerce.boolean().optional().describe(`Aucun plan`),
  planActionIds: z
    .array(z.coerce.number())
    .optional()
    .describe('Liste des identifiants des plans séparés par des virgules'),
  mesureIds: z
    .array(z.string())
    .optional()
    .describe(
      'Liste des identifiants des mesures du référentiel séparés par des virgules'
    ),
  linkedFicheIds: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste des identifiants des actions liées séparés par des virgules'
    ),
  typePeriode: typePeriodeEnumSchema.optional(),
  debutPeriode: z.iso.date().optional(),
  finPeriode: z.iso.date().optional(),
  modifiedSince: modifiedSinceSchema
    .optional()
    .describe(
      'Filtre sur la date de modification en utilisant des valeurs prédéfinies'
    ),
  texteNomOuDescription: z.string().optional(),
  axesId: z.array(z.coerce.number()).optional(),
  withSousAxes: z.coerce
    .boolean()
    .optional()
    .describe(
      'Étend `axesId` à tous les sous-axes des axes listés, à tous les niveaux. Par défaut, seuls les axes listés sont pris en compte.'
    ),
  hasAtLeastBeginningOrEndDate: z.coerce.boolean().optional(),
  noTitre: z.coerce.boolean().optional().describe(`Aucun titre`),
  noDescription: z.coerce.boolean().optional().describe(`Aucune description`),
  noObjectif: z.coerce.boolean().optional().describe(`Aucun objectif`),
  parentsId: z
    .array(z.coerce.number())
    .optional()
    .describe(
      'Liste uniquement les sous-actions associées aux actions parentes spécifiées. Exclut automatiquement les actions parentes et les autres sous-actions. Mutuellement exclusif avec `withChildren`.'
    ),
  onlyChildren: z.coerce
    .boolean()
    .optional()
    .describe(
      "Inclut uniquement les sous-actions dans les résultats. `withChildren` n'a pas besoin d'être spécifié."
    ),
  withChildren: z.coerce
    .boolean()
    .optional()
    .describe(
      'Inclut les sous-actions dans les résultats. Par défaut, les sous-actions sont exclues. Mutuellement exclusif avec `parentsId`.'
    ),
  withSousActionsMatches: z.coerce
    .boolean()
    .optional()
    .describe(
      "Applique aussi aux sous-actions les filtres sur leurs propres champs (titre, description, statut, pilotes, date de fin) : une action remonte si elle les satisfait, ou si l'une de ses sous-actions les satisfait tous. Les autres filtres portent toujours sur l'action. Sans effet avec `onlyChildren` ou `parentsId`."
    ),
  withAxesAncestors: z.coerce
    .boolean()
    .optional()
    .describe(
      'Inclut dans le champs `axes` les axes auxquels la fiche est rattachée et tous leurs antécédents. Par défaut seulement les axes auxquels la fiche est rattachée sont remontés.'
    ),
});

export const listFichesRequestFiltersSchema =
  listFichesRequestFiltersObjectSchema
    .refine((data) => !(data.parentsId && data.withChildren), {
      message:
        'Les filtres `parentsId` et `withChildren` sont mutuellement exclusifs et ne peuvent pas être utilisés simultanément.',
      path: ['parentsId', 'withChildren'],
    })
    .describe('Filtre de récupération des actions');

export type ListFichesRequestFilters = z.output<
  typeof listFichesRequestFiltersSchema
>;
export type ListFichesRequestFiltersKeys = keyof ListFichesRequestFilters;

export const isListFichesRequestFiltersKeys = (
  filters: string
): filters is ListFichesRequestFiltersKeys => {
  return Object.keys(listFichesRequestFiltersSchema.shape).includes(filters);
};

/**
 * Filtres qui portent sur les champs qu'on saisit sur une sous-action : titre,
 * description, statut, pilotes et date de fin. Avec `withSousActionsMatches`,
 * ils s'appliquent aussi aux sous-actions ; les autres filtres portent
 * toujours sur l'action.
 */
export const sousActionFieldFilterKeys = [
  'statuts',
  'noStatut',
  'utilisateurPiloteIds',
  'personnePiloteIds',
  'noPilote',
  'texteNomOuDescription',
  'noTitre',
  'noDescription',
  'hasDateDeFinPrevisionnelle',
] as const satisfies readonly ListFichesRequestFiltersKeys[];

/** La période ne porte sur la sous-action que si elle vise la date de fin. */
export const sousActionPeriodeFilterKeys = [
  'typePeriode',
  'debutPeriode',
  'finPeriode',
] as const satisfies readonly ListFichesRequestFiltersKeys[];

const isFilterValueSet = (value: unknown): boolean =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/** Au moins un filtre actif porte sur les champs d'une sous-action. */
export const hasSousActionFieldFilters = (
  filters: ListFichesRequestFilters
): boolean =>
  sousActionFieldFilterKeys.some((key) =>
    key === 'noPilote'
      ? filters.noPilote === true
      : isFilterValueSet(filters[key])
  ) ||
  (filters.typePeriode === 'fin' &&
    (isFilterValueSet(filters.debutPeriode) ||
      isFilterValueSet(filters.finPeriode)));
