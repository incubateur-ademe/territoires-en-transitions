'use client';

import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

export const useUpsertAvancementPublic = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.demarches.pcaet.cartographie.upsertAvancement.mutationOptions({
      meta: { success: appLabels.cartographiePcaetEnregistrementSucces },
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.demarches.pcaet.cartographie.pathKey(),
        }),
    })
  );
};
