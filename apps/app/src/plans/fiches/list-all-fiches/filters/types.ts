import {
  ListFichesRequestFilters,
  listFichesRequestFiltersSchema,
  Priorite,
  SANS_PRIORITE_LABEL,
  SANS_STATUT_LABEL,
  Statut,
} from '@tet/domain/plans';
import { SortValue } from '../data/use-list-fiches';

export type StatutOrNot = Statut | typeof SANS_STATUT_LABEL;
export type PrioriteOrNot = Priorite | typeof SANS_PRIORITE_LABEL;

export const WITH = 'WITH';
export const WITHOUT = 'WITHOUT';
export const WITH_RECENT = 'WITH_RECENT';
export const WITHOUT_RECENT = 'WITHOUT_RECENT';
export type WithOrWithoutOptions = typeof WITH | typeof WITHOUT;

/** Clés API de listage, hors filtres UI (badges / formulaire). */
const NON_UI_FILTER_KEYS = [
  'hasBudgetPrevisionnel',
  'mesureIds',
  'modifiedSince',
  'texteNomOuDescription',
  'parentsId',
  'onlyChildren',
  'withChildren',
  'withAxesAncestors',
  'withSousAxes',
  'enCoursSansAvancement',
  'notModifiedForOverAYear',
] as const;

export type Filters = Omit<
  ListFichesRequestFilters,
  (typeof NON_UI_FILTER_KEYS)[number]
>;
export type FilterKeys = keyof Filters | 'sort';

export const WITH_OR_WITHOUT_FILTERS_KEYS = [
  'hasIndicateurLies',
  'hasMesuresLiees',
  'hasDateDeFinPrevisionnelle',
  'hasBudget',
] as const;

export type WithOrWithoutFilterKeys =
  (typeof WITH_OR_WITHOUT_FILTERS_KEYS)[number];

/**
 * Valeur sans effet sur le filtrage : absente, liste à choix unique
 * désélectionnée (`''`), case décochée ou liste vide. Elle n'est ni reportée
 * dans l'URL, ni comptée parmi les filtres actifs.
 */
export const isEmptyFilterValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  value === false ||
  (Array.isArray(value) && value.length === 0);

export const isFilterKey = (key: string): key is FilterKeys => {
  if ((NON_UI_FILTER_KEYS as readonly string[]).includes(key)) {
    return false;
  }
  return Object.keys(listFichesRequestFiltersSchema.shape).includes(key);
};

export type FormFilters = Omit<
  Filters,
  | 'hasIndicateurLies'
  | 'hasMesuresLiees'
  | 'hasDateDeFinPrevisionnelle'
  | 'hasBudget'
  | 'statuts'
  | 'priorites'
> & {
  indicateurIds?: number[];
  hasIndicateurLies?: WithOrWithoutOptions;
  hasMesuresLiees?: WithOrWithoutOptions;
  hasDateDeFinPrevisionnelle?: WithOrWithoutOptions;
  hasBudget?: WithOrWithoutOptions;
  statuts?: StatutOrNot[];
  priorites?: PrioriteOrNot[];
  sort: SortValue;
};
