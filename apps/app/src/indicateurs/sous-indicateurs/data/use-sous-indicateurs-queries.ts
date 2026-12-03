import {
  keepPreviousData,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import {
  COLLECTIVITE_SOURCE_ID,
  type IndicateurTotalAtDate,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { chunk } from 'es-toolkit';
import { useMemo } from 'react';
import { useListIndicateurValeurs } from '../../valeurs/use-list-indicateur-valeurs';
import {
  toQueryOutcome,
  toTotalsOutcome,
  type ParentTotals,
  type SousIndicateursOutcomes,
} from '../sous-indicateurs-table-state.rules';
import {
  resolveRootSegmentation,
  scopeNodesToSegmentation,
} from '../sous-indicateurs-segmentation.rules';
import {
  toSousIndicateurNode,
  type SousIndicateurNode,
} from '../sous-indicateurs-table.rules';
import { listNodesFromIds } from './list-nodes-from-ids';
import { toNodesQueryKey } from './to-nodes-query-key';

const NODES_PAGE_SIZE = 50;
const NODES_STALE_TIME_MS = 5 * 60 * 1000;

export type SousIndicateursQueryOptions = Readonly<{
  withTotals: boolean;
  segmentation?: Segmentation;
}>;

export const useSousIndicateursQueries = (
  indicateurId: number,
  { withTotals, segmentation }: SousIndicateursQueryOptions
): SousIndicateursOutcomes => {
  const collectiviteId = useCollectiviteId();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const fetchNodesByIds = async (
    ids: readonly number[]
  ): Promise<SousIndicateurNode[]> => {
    const pages = await Promise.all(
      chunk([...ids], NODES_PAGE_SIZE).map((pageIds) =>
        queryClient.fetchQuery({
          ...trpc.indicateurs.indicateurs.list.queryOptions({
            collectiviteId,
            filters: { indicateurIds: pageIds },
            queryOptions: { page: 1, limit: NODES_PAGE_SIZE },
          }),
          staleTime: NODES_STALE_TIME_MS,
          retry: false,
        })
      )
    );
    return pages.flatMap(({ data }) => data.map(toSousIndicateurNode));
  };

  const nodesQuery = useQuery({
    queryKey: toNodesQueryKey({
      listQueryKey: trpc.indicateurs.indicateurs.list.queryKey({
        collectiviteId,
      }),
      indicateurId,
    }),
    queryFn: () =>
      listNodesFromIds({
        ids: [indicateurId],
        visitedIds: new Set(),
        listNodesByIds: fetchNodesByIds,
      }),
    staleTime: NODES_STALE_TIME_MS,
  });

  const rootSegmentation = useMemo(
    () =>
      resolveRootSegmentation({
        rootId: indicateurId,
        nodes: nodesQuery.data ?? [],
        rootSegmentation: segmentation,
      }),
    [nodesQuery.data, indicateurId, segmentation]
  );
  const nodes = useMemo(() => nodesQuery.data ?? [], [nodesQuery.data]);
  const descendantIds = useMemo(
    () => nodes.filter(({ id }) => id !== indicateurId).map(({ id }) => id),
    [nodes, indicateurId]
  );
  const parentIds = useMemo(() => {
    if (!withTotals) {
      return [];
    }
    return scopeNodesToSegmentation({
      rootId: indicateurId,
      nodes,
      rootSegmentation: segmentation,
    })
      .filter(({ enfantIds }) => enfantIds.length > 0)
      .map(({ id }) => id);
  }, [nodes, withTotals, indicateurId, segmentation]);

  const valeursIndicateurIds = useMemo(
    () => (withTotals ? [indicateurId, ...descendantIds] : descendantIds),
    [withTotals, indicateurId, descendantIds]
  );
  const valeursQuery = useListIndicateurValeurs(
    { indicateurIds: valeursIndicateurIds, sources: [COLLECTIVITE_SOURCE_ID] },
    { enabled: descendantIds.length > 0, keepPreviousData: true }
  );

  const toRequestedSegmentation = (
    parentId: number
  ): Segmentation | undefined => {
    if (parentId !== indicateurId) {
      return undefined;
    }
    return rootSegmentation;
  };

  const totals = useQueries({
    queries: parentIds.map((parentId) => ({
      ...trpc.indicateurs.valeurs.totals.queryOptions({
        collectiviteId,
        indicateurId: parentId,
        segmentation: toRequestedSegmentation(parentId),
      }),
      placeholderData: keepPreviousData,
      select: (
        totalsAtDates: readonly IndicateurTotalAtDate[]
      ): ParentTotals => ({
        indicateurId: parentId,
        totals: totalsAtDates,
      }),
    })),
    combine: toTotalsOutcome,
  });

  return useMemo(
    () => ({
      collectiviteId,
      rootSegmentation,
      nodes: toQueryOutcome({
        isError: nodesQuery.isError,
        data: nodesQuery.data,
      }),
      valeurs: toQueryOutcome({
        isError: valeursQuery.isError,
        data: valeursQuery.data?.indicateurs,
      }),
      totals,
    }),
    [
      collectiviteId,
      rootSegmentation,
      nodesQuery.isError,
      nodesQuery.data,
      valeursQuery.isError,
      valeursQuery.data,
      totals,
    ]
  );
};
