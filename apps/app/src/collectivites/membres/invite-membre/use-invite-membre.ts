import { appLabels } from '@/app/labels/catalog';
import { useToastContext } from '@/app/utils/toast/toast-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { useSendInvitation } from './use-send-invitation';
import { useRefreshPersonnes } from '../../tags/personnes/data/use-rattachements';

export const useInviteMembre = () => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const { collectiviteId } = useCurrentCollectivite();

  const { mutate: sendInvitation } = useSendInvitation();
  const refreshPersonnes = useRefreshPersonnes();

  const { setToast } = useToastContext();

  const mutation = useMutation(
    trpc.collectivites.membres.invitations.create.mutationOptions({
      onSuccess: async (data, variables) => {
        // envoi le mail que l'utilisateur existe déjà ou non
        sendInvitation({
          email: variables.email,
          invitationId: data ?? undefined,
        });

        // affiche directement une notification si l'utilisateur a déjà un
        // compte sur la plateforme, sinon l'affichage sera fait après l'envoi
        // de l'invitation
        if (!data) {
          setToast(
            'success',
            'Nouveau membre ajouté avec succès à la collectivité !'
          );
        }

        queryClient.invalidateQueries({
          queryKey: trpc.collectivites.membres.list.queryKey({
            collectiviteId,
          }),
        });

        queryClient.invalidateQueries({
          queryKey:
            trpc.collectivites.membres.invitations.listPendings.queryKey({
              collectiviteId,
            }),
        });

        if (variables.tagIds?.length) {
          await refreshPersonnes();
        } else if (!data) {
          queryClient.invalidateQueries({
            queryKey:
              trpc.collectivites.tags.personnes.listAnciensMembres.queryKey({
                collectiviteId,
              }),
          });
          await queryClient.invalidateQueries({
            queryKey: trpc.collectivites.personnes.list.pathKey(),
          });
        }
      },
      onError: async (error, variables) => {
        const key = error.data?.errorKey;
        setToast(
          'error',
          (key && appLabels.erreursApi[key]) ||
            error.message ||
            "L'utilisateur n'a pas pu être ajouté à la collectivité"
        );
        if (variables.tagIds?.length) {
          await queryClient.invalidateQueries({
            queryKey: trpc.collectivites.tags.personnes.pathKey(),
          });
        }
      },
      meta: {
        disableToast: true,
      },
    })
  );

  return {
    ...mutation,
    mutate: (
      args: Omit<Parameters<typeof mutation.mutate>[0], 'collectiviteId'>
    ) => {
      return mutation.mutateAsync({
        collectiviteId,
        ...args,
      });
    },
  };
};
