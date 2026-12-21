'use client';

import { ListIndicateursInputFilters } from '@tet/domain/indicateurs';
import { BadgeFilters, ClearAllFiltersButton, cn } from '@tet/ui';
import { removeFilterValue } from '@/app/utils/remove-filter-value';
import { IndicateurFilterCategoryKey } from './format-indicateur-filters-to-categories';
import { useIndicateurFilterCategories } from './use-indicateur-filter-categories';

const toKeys = <T,>(key: T | T[]): T[] => (Array.isArray(key) ? key : [key]);

type Props = {
  filters: ListIndicateursInputFilters;
  onFiltersChange: (filters: ListIndicateursInputFilters) => void;
  onClearAllFilters?: () => void;
  className?: string;
};

export const IndicateurFilterBadges = ({
  filters,
  onFiltersChange,
  onClearAllFilters,
  className,
}: Props) => {
  const { categories: filterCategories } =
    useIndicateurFilterCategories(filters);

  if (filterCategories.length === 0) {
    return null;
  }

  const onDeleteFilterCategory = (
    categoryKey: IndicateurFilterCategoryKey | IndicateurFilterCategoryKey[]
  ) => {
    const updatedFilters = { ...filters };
    toKeys(categoryKey).forEach((key) => {
      delete updatedFilters[key];
    });
    onFiltersChange(updatedFilters);
  };

  /** Le badge transmet la valeur : on la retire, et la clé si elle reste vide */
  const onDeleteFilterValue = ({
    categoryKey,
    valueToDelete,
  }: {
    categoryKey: IndicateurFilterCategoryKey | IndicateurFilterCategoryKey[];
    valueToDelete: string;
  }) => {
    onFiltersChange(removeFilterValue(filters, categoryKey, valueToDelete));
  };

  return (
    <div className={cn('flex gap-2 items-center flex-wrap', className)}>
      <BadgeFilters<IndicateurFilterCategoryKey>
        filterCategories={filterCategories}
        onDeleteFilterValue={onDeleteFilterValue}
        onDeleteFilterCategory={onDeleteFilterCategory}
      />
      {onClearAllFilters ? (
        <ClearAllFiltersButton onClick={onClearAllFilters} />
      ) : null}
    </div>
  );
};
