import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { useReferentielId } from '@/app/referentiels/referentiel-context';

export const useUpdateRoleMesure = () => {
  const collectiviteId = useCollectiviteId();
  const referentielId = useReferentielId();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const { isPending, mutateAsync: updateRoleMesure } = useMutation(
    trpc.referentiels.labellisations.updateRoleMesure.mutationOptions({
      // Awaitées pour que la promesse de mutation ne se résolve qu'une fois les
      // caches dérivés rafraîchis : un caller qui enchaîne sur `mutateAsync`
      // lirait sinon l'état d'avant l'écriture.
      onSettled: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.referentiels.actions.listActionsGroupedById.queryKey(
              {
                collectiviteId,
                referentielId,
              }
            ),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.referentiels.labellisations.getParcours.queryKey({
              collectiviteId,
              referentielId,
            }),
          }),
        ]);

        await queryClient.invalidateQueries({
          queryKey: trpc.referentiels.historique.list.queryKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.referentiels.historique.listUtilisateurs.queryKey(),
        });
      },
    })
  );

  return {
    isPending,
    updateRoleMesure,
  };
};
