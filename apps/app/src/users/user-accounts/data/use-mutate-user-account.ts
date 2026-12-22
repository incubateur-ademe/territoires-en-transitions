import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { CollectiviteRole } from '@tet/domain/users';

/** Après une mutation, la fiche relit le compte. */
const useRefetchUserAccounts = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: trpc.users.users.getUserAccounts.pathKey(),
    });
};

export const useSetUserVerified = () => {
  const trpc = useTRPC();
  const onSuccess = useRefetchUserAccounts();
  return useMutation(
    trpc.users.users.setUserVerified.mutationOptions({
      onSuccess,
      meta: { success: appLabels.comptesAdminVerifierSucces },
    })
  );
};

export const useSetUserDeactivated = () => {
  const trpc = useTRPC();
  const onSuccess = useRefetchUserAccounts();
  const deactivate = useMutation(
    trpc.users.users.setUserDeactivated.mutationOptions({
      onSuccess,
      meta: { success: appLabels.comptesAdminDesactiverSucces },
    })
  );
  const reactivate = useMutation(
    trpc.users.users.setUserDeactivated.mutationOptions({
      onSuccess,
      meta: { success: appLabels.comptesAdminReactiverSucces },
    })
  );
  return { deactivate, reactivate };
};

export const useUpdateAccessRole = () => {
  const trpc = useTRPC();
  const onSuccess = useRefetchUserAccounts();
  const mutation = useMutation(
    trpc.collectivites.membres.update.mutationOptions({
      onSuccess,
      meta: { success: appLabels.comptesAdminRoleModifie },
    })
  );
  return (args: {
    collectiviteId: number;
    userId: string;
    role: CollectiviteRole;
  }) => mutation.mutate([args]);
};

export const useRemoveAccess = () => {
  const trpc = useTRPC();
  const onSuccess = useRefetchUserAccounts();
  return useMutation(
    trpc.collectivites.membres.remove.mutationOptions({
      onSuccess,
      meta: { success: appLabels.comptesAdminRetirerSucces },
    })
  );
};

/**
 * Rattache l'email à une collectivité : directement s'il a un compte, par une
 * invitation sinon. Un mail prévient la personne, comme depuis la gestion des
 * membres.
 */
export const useAttachToCollectivite = (successMessage: string) => {
  const trpc = useTRPC();
  const refetch = useRefetchUserAccounts();
  const { mutate: send } = useMutation(
    trpc.collectivites.membres.invitations.send.mutationOptions()
  );
  return useMutation(
    trpc.collectivites.membres.invitations.create.mutationOptions({
      onSuccess: (invitationId, { collectiviteId, email }) => {
        refetch();
        send(
          invitationId
            ? { urlType: 'invitation', invitationId }
            : { urlType: 'rattachement', collectiviteId, to: email }
        );
      },
      meta: { success: successMessage },
    })
  );
};
