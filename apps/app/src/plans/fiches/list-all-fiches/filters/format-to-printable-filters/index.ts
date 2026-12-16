import {
  getPilotesValues,
  getReferentsValues,
} from '@/app/collectivites/tags/personnes.utils';
import { FilterCategory, FilterValueWithLabel } from '@tet/ui';
import { uniqBy } from 'es-toolkit/array';
import { getFilterLabel } from '../labels';
import {
  BUDGET_OPTIONS,
  FILTRE_DATE_DE_FIN_PREVISIONNELLE_OPTIONS,
  INDICATEURS_OPTIONS,
  MESURES_LIEES_OPTIONS,
} from '../options';
import {
  FilterKeys,
  FormFilters,
  isFilterKey,
  WithOrWithoutFilterKeys,
} from '../types';
import { createDateFilterLabel } from './create-date-filter-label';

type ToFilterValues = (
  key: FilterKeys,
  values: any[]
) => FilterValueWithLabel[];

const findLabelByValue = (
  options: Array<{ label: string; value: string }>,
  value: string
): string => {
  return options.find((option) => option.value === value)?.label || value;
};

/**
 * List of filter keys that are displayed as a category only in the filter badges
 */
export const CHECKBOX_FILTERS_KEYS = [
  'noPilote',
  'ameliorationContinue',
  'restreint',
  'noServicePilote',
  'noStatut',
  'noPriorite',
  'noReferent',
  'doesBelongToSeveralPlans',
  'noTag',
  'noThematique',
  'noTitre',
  'noDescription',
  'noObjectif',
  'noPlan',
  'withSousActionsMatches',
] as const;
export type CheckboxFilterKeys = (typeof CHECKBOX_FILTERS_KEYS)[number];
export const filtersByCheckboxProperties: Record<
  CheckboxFilterKeys,
  { onlyShowCategory: boolean; defaultValue: boolean }
> = {
  noPilote: { onlyShowCategory: true, defaultValue: false },
  ameliorationContinue: { onlyShowCategory: true, defaultValue: false },
  restreint: { onlyShowCategory: true, defaultValue: false },
  noServicePilote: { onlyShowCategory: true, defaultValue: false },
  noStatut: { onlyShowCategory: true, defaultValue: false },
  noPriorite: { onlyShowCategory: true, defaultValue: false },
  noReferent: { onlyShowCategory: true, defaultValue: false },
  doesBelongToSeveralPlans: { onlyShowCategory: true, defaultValue: false },
  noTag: { onlyShowCategory: true, defaultValue: false },
  noThematique: { onlyShowCategory: true, defaultValue: false },
  noTitre: { onlyShowCategory: true, defaultValue: false },
  noDescription: { onlyShowCategory: true, defaultValue: false },
  noObjectif: { onlyShowCategory: true, defaultValue: false },
  noPlan: { onlyShowCategory: true, defaultValue: false },
  withSousActionsMatches: { onlyShowCategory: true, defaultValue: false },
};

const periodRelatedKeys: FilterKeys[] = [
  'typePeriode',
  'debutPeriode',
  'finPeriode',
];
const createDateFilterContent = (
  filters: FormFilters
): {
  dateFilterCategory: FilterCategory<FilterKeys> | null;
  remainingFilters: FormFilters;
} => {
  const dateFilterLabel = createDateFilterLabel(filters);
  const remainingFilters = { ...filters };
  // Create a new filters object without the date-related keys
  periodRelatedKeys.forEach((key) => {
    delete remainingFilters[key];
  });
  if (!dateFilterLabel) {
    return { dateFilterCategory: null, remainingFilters };
  }

  return {
    dateFilterCategory: {
      key: periodRelatedKeys,
      title: dateFilterLabel,
      selectedFilters: [],
      onlyShowCategory: true,
    },
    remainingFilters,
  };
};

const WITH_OR_WITHOUT_FILTERS_OPTIONS: Record<
  WithOrWithoutFilterKeys,
  Array<{ label: string; value: string }>
> = {
  hasIndicateurLies: INDICATEURS_OPTIONS,
  hasMesuresLiees: MESURES_LIEES_OPTIONS,
  hasDateDeFinPrevisionnelle: FILTRE_DATE_DE_FIN_PREVISIONNELLE_OPTIONS,
  hasBudget: BUDGET_OPTIONS,
} as const;

const PILOTE_KEYS: FilterKeys[] = ['utilisateurPiloteIds', 'personnePiloteIds'];
const REFERENT_KEYS: FilterKeys[] = [
  'utilisateurReferentIds',
  'personneReferenteIds',
];

const isWithOrWithoutOptionFilter = (
  key: FilterKeys
): key is WithOrWithoutFilterKeys => key in WITH_OR_WITHOUT_FILTERS_OPTIONS;
const isCheckboxFilter = (key: FilterKeys): key is CheckboxFilterKeys =>
  key in filtersByCheckboxProperties;
const isPiloteFilter = (key: FilterKeys): boolean => PILOTE_KEYS.includes(key);
const isReferentFilter = (key: FilterKeys): boolean =>
  REFERENT_KEYS.includes(key);

const createBooleanFilterCategory = (
  key: WithOrWithoutFilterKeys,
  value: any
): FilterCategory<FilterKeys> => {
  const options = WITH_OR_WITHOUT_FILTERS_OPTIONS[key] ?? [];
  return {
    key,
    title: getFilterLabel(key),
    selectedFilters: [{ value, label: findLabelByValue(options, value) }],
    onlyShowCategory:
      filtersByCheckboxProperties[key as CheckboxFilterKeys]
        ?.onlyShowCategory ?? false,
  };
};

const createPiloteFilterCategory = (
  filters: FormFilters,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> => {
  const pilotes = getPilotesValues(filters);

  return {
    key: PILOTE_KEYS,
    title: getFilterLabel('utilisateurPiloteIds'),
    selectedFilters: getFilterValuesWithLabels('utilisateurPiloteIds', pilotes),
    onlyShowCategory: false,
  };
};

const createCustomTagFilterCategory = (
  filters: FormFilters,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> => {
  return {
    key: 'libreTagsIds',
    title: getFilterLabel('libreTagsIds'),
    selectedFilters: getFilterValuesWithLabels(
      'libreTagsIds',
      filters.libreTagsIds ?? []
    ),
    onlyShowCategory: false,
  };
};

const createInstanceGouvernanceTagFilterCategory = (
  filters: FormFilters,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> => {
  return {
    key: 'instanceGouvernanceIds',
    title: getFilterLabel('instanceGouvernanceIds'),
    selectedFilters: getFilterValuesWithLabels(
      'instanceGouvernanceIds',
      filters.instanceGouvernanceIds ?? []
    ),
    onlyShowCategory: false,
  };
};

const createReferentFilterCategory = (
  filters: FormFilters,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> => {
  const referents = getReferentsValues(filters);

  return {
    key: REFERENT_KEYS,
    title: getFilterLabel('utilisateurReferentIds'),
    selectedFilters: getFilterValuesWithLabels(
      'utilisateurReferentIds',
      referents
    ),
    onlyShowCategory: false,
  };
};

const createDefaultFilterCategory = (
  key: FilterKeys,
  value: any,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> | null => {
  /**
   * Allow to remove filters that are equal to their default value (when a checkbox is not checked by default)
   */
  if (
    isCheckboxFilter(key) &&
    value === filtersByCheckboxProperties[key].defaultValue
  ) {
    return null;
  }

  const selectedFilters = getFilterValuesWithLabels(
    key,
    Array.isArray(value) ? value : [value]
  );

  return {
    key,
    title: getFilterLabel(key),
    selectedFilters,
    onlyShowCategory:
      filtersByCheckboxProperties[key as CheckboxFilterKeys]
        ?.onlyShowCategory ?? false,
  };
};

const processFilterEntry = (
  [key, value]: [string, any],
  filters: FormFilters,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys> | null => {
  if (isFilterKey(key) === false) {
    return null;
  }
  if (isWithOrWithoutOptionFilter(key)) {
    return createBooleanFilterCategory(key, value);
  }

  if (isPiloteFilter(key)) {
    return createPiloteFilterCategory(filters, getFilterValuesWithLabels);
  }

  if (isReferentFilter(key)) {
    return createReferentFilterCategory(filters, getFilterValuesWithLabels);
  }
  if (key === 'libreTagsIds') {
    return createCustomTagFilterCategory(filters, getFilterValuesWithLabels);
  }
  if (key === 'instanceGouvernanceIds') {
    return createInstanceGouvernanceTagFilterCategory(
      filters,
      getFilterValuesWithLabels
    );
  }
  return createDefaultFilterCategory(key, value, getFilterValuesWithLabels);
};

export const formatToPrintableFilters = (
  filters: FormFilters,
  readonlyFilters: Partial<FormFilters>,
  getFilterValuesWithLabels: ToFilterValues
): FilterCategory<FilterKeys>[] => {
  const { dateFilterCategory, remainingFilters } =
    createDateFilterContent(filters);

  const filterCategories: FilterCategory<FilterKeys>[] = Object.entries(
    remainingFilters
  )
    .filter(([_, value]) => value !== undefined)
    .map((entry) => {
      const category = processFilterEntry(
        entry,
        filters,
        getFilterValuesWithLabels
      );
      if (category && readonlyFilters[entry[0] as FilterKeys]) {
        category.readonly = true;
      }
      return category;
    })
    .filter(
      (category): category is FilterCategory<FilterKeys> => category !== null
    );
  const uniqFilterCategories = uniqBy(filterCategories, (obj) =>
    Array.isArray(obj.key) ? obj.key.join('|') : obj.key.toString()
  );

  // Le périmètre « Sous-actions incluses » s'affiche toujours en dernier.
  const isSousActionsScope = (category: FilterCategory<FilterKeys>) =>
    category.key === 'withSousActionsMatches';
  const formattedFilterCategories = [
    ...uniqFilterCategories.filter((category) => !isSousActionsScope(category)),
    ...(dateFilterCategory ? [dateFilterCategory] : []),
    ...uniqFilterCategories.filter(isSousActionsScope),
  ];

  // Define the readonly property for the filter categories
  formattedFilterCategories.forEach((category) => {
    if (category) {
      const categoryKeys = Array.isArray(category.key)
        ? category.key
        : [category.key];
      categoryKeys.forEach((key) => {
        if (readonlyFilters[key]) {
          category.readonly = true;
        }
      });
    }
  });

  return formattedFilterCategories;
};
