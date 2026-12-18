'use client';

import { getPersonneStringId } from '@/app/collectivites/tags/personnes.utils';
import { usePersonneListe } from '@/app/collectivites/tags/use-list-personnes';
import {
  SousActionsMatches,
  useCountSousActionsMatches,
} from '@/app/plans/fiches/list-all-fiches/data/use-count-sous-actions-matches';
import { FicheListItem } from '@/app/plans/fiches/list-all-fiches/data/use-list-fiches';
import { TOption } from '@/app/ui/shared/select/commons';
import { useCollectiviteId } from '@tet/api/collectivites';
import { Plan, SecteurReglementaire } from '@tet/domain/plans';
import { FilterValueWithLabel } from '@tet/ui';
import { removeFilterValue } from '@/app/utils/remove-filter-value';
import { createContext, ReactNode, useContext, useMemo } from 'react';
import { useFichesActionFiltresListe } from '../data/use-fiches-filters-list';
import { appLabels } from '@/app/labels/catalog';
import { getAxeLabel } from '@/app/plans/plans/components/filter-options';
import { PlanFilterKey, planFilterLabels } from './plan-filters.fields';
import { FormFilters } from '../data/use-fiches-filters-list/types';
/** Filtres à valeurs, plus le périmètre « Sous-actions incluses » en badge */
export type CurrentFiltersKeys =
  | PlanFilterKey
  | 'axeIds'
  | 'secteursReglementaires'
  | 'withSousActionsMatches';

const currentFilterLabels: Record<CurrentFiltersKeys, string> = {
  ...planFilterLabels,
  axeIds: appLabels.suiviPlanAxe,
  secteursReglementaires: appLabels.filtreSecteursReglementaires,
  withSousActionsMatches: appLabels.filtresSousActionsIncluses,
};

type PlanActionFiltersContextType = {
  plan: Plan;
  filters: FormFilters;
  setFilters: (filters: FormFilters) => void;
  isFiltered: boolean;
  isLoading: boolean;
  filtersCount: number;
  filteredResults: FicheListItem[];
  resetFilters: () => void;
  onDeleteFilterCategory: (
    key: CurrentFiltersKeys | CurrentFiltersKeys[]
  ) => void;
  personneOptions: TOption[];
  onDeleteFilterValue: ({
    categoryKey,
    valueToDelete,
  }: {
    categoryKey: CurrentFiltersKeys | CurrentFiltersKeys[];
    valueToDelete: string;
  }) => void;
  getFilterValuesWithLabels: (
    categoryKey: CurrentFiltersKeys,
    values: string[]
  ) => FilterValueWithLabel[];
  getFilterLabel: (key: CurrentFiltersKeys) => string;
  /** Sous-actions qui correspondent aux filtres, et leurs actions */
  sousActionsMatches?: SousActionsMatches;
  includeSousActions: () => void;
};

const PlanFiltersContext = createContext<PlanActionFiltersContextType | null>(
  null
);

export const PlanFiltersProvider = ({
  plan,
  children,
}: {
  children: ReactNode;
  plan: Plan;
}) => {
  const collectiviteId = useCollectiviteId();

  const initialFilters: FormFilters = {
    collectiviteId,
    axes: [plan.id],
  };
  const { data: personnes } = usePersonneListe();

  const { filters, setFilters, items, filtersCount, isLoading, queryFilters } =
    useFichesActionFiltresListe({
      parameters: {
        collectiviteId,
        axes: plan.axes.map((axe) => axe.id),
      },
    });

  const onDeleteFilterCategory = (
    key: CurrentFiltersKeys | CurrentFiltersKeys[]
  ) => {
    const keys = Array.isArray(key) ? key : [key];
    const newFilters = { ...filters };
    keys.forEach((k) => {
      delete newFilters[k];
    });
    setFilters(newFilters);
  };

  const personneOptions = useMemo(() => {
    return (
      personnes?.map((personne) => ({
        value: getPersonneStringId(personne),
        label: personne.nom,
      })) ?? []
    );
  }, [personnes]);

  /** Libellé affiché dans un badge pour une valeur de filtre */
  const getValueLabel = (key: CurrentFiltersKeys, value: string): string => {
    if (key === 'axeIds') {
      return getAxeLabel(plan.axes, Number(value));
    }
    if (key === 'secteursReglementaires') {
      return (
        appLabels.ficheSecteurReglementaireLabels[
          value as SecteurReglementaire
        ] ?? value
      );
    }
    return (
      personneOptions.find((personne) => personne.value === value)?.label ??
      value
    );
  };

  const onDeleteFilterValue = ({
    categoryKey,
    valueToDelete,
  }: {
    categoryKey: CurrentFiltersKeys | CurrentFiltersKeys[];
    valueToDelete: string;
  }) => {
    const keys = (
      Array.isArray(categoryKey) ? categoryKey : [categoryKey]
    ).filter(
      (k): k is Exclude<CurrentFiltersKeys, 'withSousActionsMatches'> =>
        k !== 'withSousActionsMatches'
    );
    setFilters(removeFilterValue(filters, keys, valueToDelete));
  };

  const getFilterValuesWithLabels = (
    key: CurrentFiltersKeys,
    values: string[]
  ): FilterValueWithLabel[] =>
    values.map((value) => ({ value, label: getValueLabel(key, value) }));

  const hasNoResult = !isLoading && items.length === 0;
  const sousActionsMatches = useCountSousActionsMatches({
    collectiviteId,
    filters: queryFilters,
    enabled: !!filters.withSousActionsMatches || hasNoResult,
  });

  return (
    <PlanFiltersContext
      value={{
        plan,
        filters,
        setFilters,
        isFiltered: filtersCount > 0,
        isLoading,
        filtersCount,
        filteredResults: items,
        resetFilters: () => setFilters(initialFilters),
        onDeleteFilterCategory,
        personneOptions,
        onDeleteFilterValue,
        getFilterValuesWithLabels,
        getFilterLabel: (key) => currentFilterLabels[key],
        sousActionsMatches,
        includeSousActions: () =>
          setFilters({ ...filters, withSousActionsMatches: true }),
      }}
    >
      {children}
    </PlanFiltersContext>
  );
};

export const usePlanFilters = () => {
  const context = useContext(PlanFiltersContext);
  if (!context) {
    throw new Error('usePlanFilters must be used within a PlanFiltersProvider');
  }
  return context;
};
