import { PersonneOption } from '@/app/collectivites/tags/personnes.utils';
import { appLabels } from '@/app/labels/catalog';
import PrioritesFilterDropdown from '@/app/ui/dropdownLists/ficheAction/priorites/PrioritesFilterDropdown';
import StatutsFilterDropdown from '@/app/ui/dropdownLists/ficheAction/statuts/StatutsFilterDropdown';
import { SANS_PILOTE_LABEL, SANS_REFERENT_LABEL } from '@tet/domain/plans';
import { Field, SelectFilter } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';
import { FormFilters } from '../data/use-fiches-filters-list/types';

export type PlanFilterKey = Exclude<
  keyof FormFilters,
  // `axeIds` et `secteursReglementaires` sont propres à la vue plan : le suivi a ses propres axes
  | 'collectiviteId'
  | 'axes'
  | 'withSousActionsMatches'
  | 'axeIds'
  | 'secteursReglementaires'
>;

export const planFilterLabels: Record<PlanFilterKey, string> = {
  priorites: capitalize(appLabels.niveauPriorite),
  statuts: capitalize(appLabels.ficheStatut),
  referents: appLabels.personneElue(),
  pilotes: appLabels.personnePilote(),
  suivi: appLabels.planFiltreSuivi,
};

export const PlanFiltersFields = ({
  filters,
  setFilters,
  personneOptions,
  hiddenKeys = [],
}: {
  filters: FormFilters;
  setFilters: (filters: FormFilters) => void;
  personneOptions: PersonneOption[];
  hiddenKeys?: PlanFilterKey[];
}) => {
  const getFilterLabel = (key: PlanFilterKey) => planFilterLabels[key];
  return (
    <>
      {!hiddenKeys.includes('pilotes') && (
        <Field title={getFilterLabel('pilotes')}>
          <SelectFilter
            dataTest="plans.filtres.pilotes"
            values={filters.pilotes ?? []}
            options={[
              {
                value: SANS_PILOTE_LABEL,
                label: SANS_PILOTE_LABEL,
              },
              ...personneOptions,
            ]}
            onChange={({ values }) =>
              setFilters({
                ...filters,
                pilotes: Array.isArray(values) ? (values as string[]) : [],
              })
            }
            disabled={personneOptions.length === 0}
            isSearcheable
          />
        </Field>
      )}
      {!hiddenKeys.includes('statuts') && (
        <Field title={getFilterLabel('statuts')}>
          <StatutsFilterDropdown
            values={filters.statuts}
            onChange={(statuts) =>
              setFilters({
                ...filters,
                statuts,
              })
            }
          />
        </Field>
      )}
      {!hiddenKeys.includes('referents') && (
        <Field title={getFilterLabel('referents')}>
          <SelectFilter
            values={filters.referents ?? []}
            options={[
              {
                value: SANS_REFERENT_LABEL,
                label: SANS_REFERENT_LABEL,
              },
              ...personneOptions,
            ]}
            onChange={({ values }) =>
              setFilters({
                ...filters,
                referents: Array.isArray(values) ? (values as string[]) : [],
              })
            }
            disabled={personneOptions.length === 0}
            isSearcheable
          />
        </Field>
      )}
      {!hiddenKeys.includes('priorites') && (
        <Field title={getFilterLabel('priorites')}>
          <PrioritesFilterDropdown
            values={filters.priorites}
            onChange={(priorites) => setFilters({ ...filters, priorites })}
          />
        </Field>
      )}
    </>
  );
};
