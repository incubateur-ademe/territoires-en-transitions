import { appLabels } from '@/app/labels/catalog';
import { SousActionsScopeField } from '@/app/plans/fiches/list-all-fiches/sous-actions-scope/sous-actions-scope.field';
import { AxesFilterDropdown } from '@/app/plans/plans/components/axes-filter.dropdown';
import { SecteursFilterDropdown } from '@/app/plans/plans/components/secteurs-filter.dropdown';
import {
  isSecteursFilterVisible,
  toAxesFilterOptions,
} from '@/app/plans/plans/components/filter-options';
import { useListPlanSecteursCounts } from '@/app/plans/plans/secteurs-counts/data/use-list-plan-secteurs-counts';
import { FiltersGenericButtonMenu } from '@/app/ui/lists/filters.generic-button-menu';
import { Field } from '@tet/ui';
import { usePlanFilters } from './plan-filters.context';
import { PlanFiltersFields } from './plan-filters.fields';

export const FiltersMenuButton = () => {
  const { filtersCount } = usePlanFilters();

  return (
    <FiltersGenericButtonMenu
      activeFiltersCount={filtersCount}
      menuClassName="md:w-[44rem] max-w-[calc(100vw-2rem)]"
    >
      <MenuContent />
    </FiltersGenericButtonMenu>
  );
};

const MenuContent = () => {
  const { plan, filters, setFilters, personneOptions } = usePlanFilters();
  const { isEnabled: isSecteursEnabled, countsByPlanId } =
    useListPlanSecteursCounts(plan.collectiviteId, [plan.id]);

  return (
    <div className="flex flex-col gap-4">
      {/* le périmètre vaut pour tous les filtres : sur toute la largeur */}
      <SousActionsScopeField
        hintLabel={appLabels.filtresPerimetreInfoPlan}
        withSousActionsMatches={!!filters.withSousActionsMatches}
        onChange={(withSousActionsMatches) =>
          setFilters({
            ...filters,
            withSousActionsMatches: withSousActionsMatches || undefined,
          })
        }
      />
      {/* grille remplie ligne à ligne : pilote | statut, élue | priorité,
          axe | secteurs (les champs de PlanFiltersFields en sont les cases) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
        <PlanFiltersFields
          filters={filters}
          setFilters={setFilters}
          personneOptions={personneOptions}
        />
        <Field title={appLabels.suiviPlanAxe}>
          <AxesFilterDropdown
            options={toAxesFilterOptions([plan])}
            values={filters.axeIds ?? []}
            onChange={(axeIds) => setFilters({ ...filters, axeIds })}
            dataTest="plans.filtres.axes"
          />
        </Field>
        {/* flag désactivé : les secteurs de l'URL sont ignorés par le hook */}
        {isSecteursEnabled &&
          isSecteursFilterVisible({
            selected: filters.secteursReglementaires,
            planIds: [plan.id],
            countsByPlanId,
          }) && (
            <Field title={appLabels.filtreSecteursReglementaires}>
              <SecteursFilterDropdown
                values={filters.secteursReglementaires ?? []}
                onChange={(secteursReglementaires) =>
                  setFilters({ ...filters, secteursReglementaires })
                }
                dataTest="plans.filtres.secteurs"
              />
            </Field>
          )}
      </div>
    </div>
  );
};
