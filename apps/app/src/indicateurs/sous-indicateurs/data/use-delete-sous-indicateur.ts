import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { Event, useEventTracker } from '@tet/ui';
import { useCallback } from 'react';
import type { SousIndicateursOnDelete } from '@/app/indicateurs/indicateurs/use-delete-indicateur';
import { invalidateIndicateurValeursQueries } from '../../valeurs/invalidate-indicateur-valeurs-queries';

export type DeleteSousIndicateur = (target: {
  indicateurId: number;
  sousIndicateurs: SousIndicateursOnDelete;
}) => void;

export const useDeleteSousIndicateur = (): DeleteSousIndicateur => {
  const collectiviteId = useCollectiviteId();
  const tracker = useEventTracker();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { mutate } = useMutation(
    trpc.indicateurs.indicateurs.delete.mutationOptions({
      meta: {
        success: appLabels.indicateurSousIndicateurSupprime,
        error: appLabels.indicateurSousIndicateurSupprimeErreur,
      },
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.indicateurs.indicateurs.list.pathKey(),
          }),
          invalidateIndicateurValeursQueries({
            queryClient,
            trpc,
            collectiviteId,
          }),
        ]);
      },
    })
  );

  return useCallback(
    ({ indicateurId, sousIndicateurs }) =>
      mutate(
        { indicateurId, collectiviteId, sousIndicateurs },
        {
          onSuccess: () =>
            tracker(Event.indicateurs.deleteIndicateur, { indicateurId }),
        }
      ),
    [mutate, collectiviteId, tracker]
  );
};
