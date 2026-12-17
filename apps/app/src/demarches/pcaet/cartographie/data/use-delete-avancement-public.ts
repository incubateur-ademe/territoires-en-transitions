'use client';

import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

export const useDeleteAvancementPublic = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.demarches.pcaet.cartographie.deleteAvancement.mutationOptions({
      meta: { success: appLabels.cartographiePcaetEffacerSucces },
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.demarches.pcaet.cartographie.pathKey(),
        }),
    })
  );
};
