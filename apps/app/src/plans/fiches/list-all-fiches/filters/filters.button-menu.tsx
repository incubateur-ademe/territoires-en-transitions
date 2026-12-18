import { FiltersGenericButtonMenu } from '@/app/ui/lists/filters.generic-button-menu';
import { useFicheActionFilters } from './fiche-action-filters-context';
import { ToutesLesFichesFiltersForm } from './toutes-les-fiches-filters.form';

export const FiltersButtonMenu = () => {
  const { filters, setFilters, activeFiltersCount, readonlyFilters } =
    useFicheActionFilters();

  return (
    <FiltersGenericButtonMenu
      activeFiltersCount={activeFiltersCount}
      // largeur fixe : sinon le menu suit son contenu et change de taille
      // quand un groupe se déplie
      menuClassName="md:w-[44rem] max-w-[calc(100vw-2rem)]"
    >
      <ToutesLesFichesFiltersForm
        filters={filters}
        readonlyFilters={readonlyFilters}
        setFilters={setFilters}
        showsSousActionsScope
      />
    </FiltersGenericButtonMenu>
  );
};
