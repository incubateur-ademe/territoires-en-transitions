import { FicheListItem } from '@/app/plans/fiches/list-all-fiches/data/use-list-fiches';
import { useFeatureFlagState } from '@/app/utils/posthog/use-is-feature-flag-enabled';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { ListFichesRequestFilters } from '@tet/domain/plans';
import { parseAsJson, useQueryState } from 'nuqs';
import * as formatter from './filter-formatters';
import { Filters, FormFilters, searchParametersSchema } from './types';

type Args = {
  parameters: {
    collectiviteId: number;
    axes: number[];
  };
};

const countActiveFilters = (formattedFilters: FormFilters): number => {
  const filterKeysToConsider: (keyof FormFilters)[] = [
    'pilotes',
    'referents',
    'statuts',
    'priorites',
    'suivi',
    'axeIds',
    'secteursReglementaires',
  ] as const;

  return filterKeysToConsider.filter((key) => {
    const value = formattedFilters[key as keyof FormFilters];
    if (Array.isArray(value)) {
      return value?.length > 0;
    }
    return !!value;
  }).length;
};

export const useFichesActionFiltresListe = ({
  parameters,
}: Args): {
  items: FicheListItem[];
  isLoading: boolean;
  total: number;
  filters: FormFilters;
  /** Filtres envoyés à `listFiches` */
  queryFilters: ListFichesRequestFilters;
  filtersCount: number;
  setFilters: (filters: FormFilters) => void;
} => {
  const collectiviteId = useCollectiviteId();
  const trpcClient = useTRPC();

  const [rawFilters, setFilters] = useQueryState(
    'filters',
    parseAsJson(searchParametersSchema.parse)
  );

  const isSecteursEnabled = useFeatureFlagState('is-fiche-secteurs-enabled');

  // l'URL peut porter des axes d'un autre plan, ou des secteurs alors que le
  // flag est désactivé : ils ne filtrent pas, ils ne sont donc ni comptés ni
  // affichés
  const filtersWithCollectiviteId: Filters = {
    ...rawFilters,
    axeIds: rawFilters?.axeIds?.filter((id) => parameters.axes.includes(id)),
    secteursReglementaires:
      isSecteursEnabled === false
        ? undefined
        : rawFilters?.secteursReglementaires,
    collectiviteId,
  };

  const queryFilters = formatter.toPlanQueryFilters(
    filtersWithCollectiviteId,
    parameters.axes
  );

  const { data, isLoading } = useQuery(
    trpcClient.plans.fiches.listFiches.queryOptions({
      collectiviteId,
      filters: queryFilters,
    })
  );

  const formattedFilters = formatter.toFilters(filtersWithCollectiviteId);

  const setFiltersHandler = (filters: FormFilters) => {
    const rawFilters = formatter.splitReferentsAndPilotesIds(filters);
    setFilters(rawFilters);
  };

  return {
    ...(data
      ? { items: data.data, total: data.count }
      : { items: [], total: 0 }),
    isLoading,
    filters: formattedFilters,
    queryFilters,
    setFilters: setFiltersHandler,
    filtersCount: countActiveFilters(formattedFilters),
  };
};
