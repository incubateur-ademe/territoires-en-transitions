import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { useCallback, useRef } from 'react';
import { invalidateIndicateurValeursQueries } from '../../valeurs/invalidate-indicateur-valeurs-queries';

export type CreateSousIndicateur = (
  input: Readonly<{
    parentId: number;
    titre: string;
    titreSecondSousIndicateur?: string;
  }>,
  options?: Readonly<{ onCreated: (indicateurId: number) => void }>
) => void;

export const useCreateSousIndicateur = (): CreateSousIndicateur => {
  const collectiviteId = useCollectiviteId();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isCreatingRef = useRef(false);
  const { mutate } = useMutation(
    trpc.indicateurs.indicateurs.create.mutationOptions({
      meta: {
        success: appLabels.indicateurSousIndicateurCree,
        error: appLabels.indicateurSousIndicateurCreeErreur,
      },
      onSuccess: () => {
        void Promise.all([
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
    ({ parentId, titre, titreSecondSousIndicateur }, options) => {
      if (isCreatingRef.current) {
        return;
      }
      isCreatingRef.current = true;
      mutate(
        { collectiviteId, parentId, titre, titreSecondSousIndicateur },
        {
          onSuccess: (indicateurId) => options?.onCreated(indicateurId),
          onSettled: () => {
            isCreatingRef.current = false;
          },
        }
      );
    },
    [mutate, collectiviteId]
  );
};
