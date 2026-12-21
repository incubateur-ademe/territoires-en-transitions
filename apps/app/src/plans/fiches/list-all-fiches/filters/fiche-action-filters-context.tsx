'use client';

import { useFeatureFlagState } from '@/app/utils/posthog/use-is-feature-flag-enabled';
import { removeFilterValue } from '@/app/utils/remove-filter-value';
import { Event, FilterValueWithLabel, useEventTracker } from '@tet/ui';
import { omit } from 'es-toolkit';
import { createContext, ReactNode, useContext } from 'react';
import { pruneAxesOfUnselectedPlans } from './axes-filter.utils';
import { countActiveFicheFilters } from './count-active-fiche-filters';
import { useFicheFiltersFromUrl } from './filter-converter';
import { FilterKeys, FormFilters } from './types';
import { getFilterValuesWithLabels as getFilterValuesWithLabelsFromConfig } from './get-filter-values-with-labels';
import { useFicheActionFiltersData } from './use-fiche-action-filters-data';

type FicheActionFiltersContextType = {
  filters: FormFilters;
  readonlyFilters: Partial<FormFilters>;
  setFilters: (filters: Partial<FormFilters>) => void;
  resetFilters: () => void;
  activeFiltersCount: number;
  onDeleteFilterCategory: (key: FilterKeys | FilterKeys[]) => void;
  onDeleteFilterValue: ({
    categoryKey,
    valueToDelete,
  }: {
    categoryKey: FilterKeys | FilterKeys[];
    valueToDelete: string;
  }) => void;
  getFilterValuesWithLabels: (
    categoryKey: FilterKeys,
    values: string[] | number[]
  ) => FilterValueWithLabel[];
};

const FicheActionFiltersContext =
  createContext<FicheActionFiltersContextType | null>(null);

export const FicheActionFiltersProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const tracker = useEventTracker();
  const { plans, lookupConfig } = useFicheActionFiltersData();

  const { filters: filterParams, setFilters: setFilterParams } =
    useFicheFiltersFromUrl();

  // l'URL peut porter des secteurs alors que le flag est désactivé : ils ne
  // filtrent pas, ils ne sont donc ni comptés ni affichés
  const isSecteursEnabled = useFeatureFlagState('is-fiche-secteurs-enabled');
  const formFilters: FormFilters =
    isSecteursEnabled === false
      ? omit(filterParams, ['secteursReglementaires'])
      : filterParams;

  const updateURLSearchParameters = (filters: Partial<FormFilters>) => {
    // un plan retiré (badge, catégorie, formulaire) emporte ses axes
    const newFilters = pruneAxesOfUnselectedPlans(filters, plans);
    setFilterParams(newFilters);
    tracker(Event.updateFiltres, {
      filtreValues: newFilters,
    });
  };

  const setFilters = (newFormFilters: Partial<FormFilters>) => {
    updateURLSearchParameters(newFormFilters);
  };

  const resetFilters = () => {
    updateURLSearchParameters({});
  };

  const onDeleteFilterCategory = (key: FilterKeys | FilterKeys[]) => {
    const newFilters = { ...formFilters };
    if (Array.isArray(key)) {
      key.forEach((k) => delete newFilters[k]);
    } else {
      delete newFilters[key];
    }
    updateURLSearchParameters(newFilters);
  };
  const onDeleteFilterValue = ({
    categoryKey,
    valueToDelete,
  }: {
    categoryKey: FilterKeys | FilterKeys[];
    valueToDelete: string;
  }) => {
    updateURLSearchParameters(
      removeFilterValue(formFilters, categoryKey, valueToDelete)
    );
  };

  const getFilterValuesWithLabels = (
    categoryKey: FilterKeys,
    values: string[] | number[]
  ) => getFilterValuesWithLabelsFromConfig(lookupConfig, categoryKey, values);
  return (
    <FicheActionFiltersContext
      value={{
        filters: formFilters,
        readonlyFilters: {},
        setFilters,
        resetFilters,
        activeFiltersCount: countActiveFicheFilters(formFilters),
        onDeleteFilterCategory,
        onDeleteFilterValue,
        getFilterValuesWithLabels,
      }}
    >
      {children}
    </FicheActionFiltersContext>
  );
};

export const useFicheActionFilters = () => {
  const context = useContext(FicheActionFiltersContext);
  if (!context) {
    throw new Error(
      'useFicheActionFilters must be used within a FicheActionFiltersProvider'
    );
  }
  return context;
};
