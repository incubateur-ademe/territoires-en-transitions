import { homePath } from '@/app/app/paths';
import {
  QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

/**
 * L'identité change côté serveur : rien de ce qui a été lu sous l'ancienne ne
 * doit survivre, ni dans le cache ni dans les composants serveur.
 */
const reloadAsNewIdentity = (queryClient: QueryClient) => {
  queryClient.clear();
  window.location.assign(homePath);
};

export const useStartImpersonation = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.users.impersonations.start.mutationOptions({
      onSuccess: () => reloadAsNewIdentity(queryClient),
    })
  );
};

export const useStopImpersonation = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.users.impersonations.stop.mutationOptions({
      onSuccess: () => reloadAsNewIdentity(queryClient),
    })
  );
};
