import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { sortBy } from 'es-toolkit';
import { ListFichesOutput } from '../../fiches/list-all-fiches/data/use-list-fiches';

export const useUpdateSousActionsOrdre = () => {
  const collectiviteId = useCollectiviteId();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.plans.fiches.updateSousActionsOrdre.mutationOptions({
      onMutate: async ({ ficheId, sousActionIds }) => {
        const sousActionsFilter = trpc.plans.fiches.listFiches.queryFilter({
          collectiviteId,
          filters: { parentsId: [ficheId] },
        });

        await queryClient.cancelQueries(sousActionsFilter);

        const rangs = new Map(sousActionIds.map((id, rang) => [id, rang]));

        queryClient.setQueriesData(
          sousActionsFilter,
          (previous: ListFichesOutput | undefined) =>
            previous && {
              ...previous,
              data: sortBy(previous.data, [
                ({ id }) => rangs.get(id) ?? sousActionIds.length,
              ]),
            }
        );
      },

      onSettled: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.plans.fiches.listFiches.queryKey(),
        }),

      meta: { error: appLabels.sousActionOrdreErreur },
    })
  );
};
