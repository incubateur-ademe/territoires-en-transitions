'use client';

import { removeFilterValue } from '@/app/utils/remove-filter-value';
import { Event, FilterValueWithLabel, useEventTracker } from '@tet/ui';
import { createContext, ReactNode, useContext } from 'react';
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
  const { lookupConfig } = useFicheActionFiltersData();

  const { filters: filterParams, setFilters: setFilterParams } =
    useFicheFiltersFromUrl();

  const formFilters = filterParams;

  const updateURLSearchParameters = (newFilters: Partial<FormFilters>) => {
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
