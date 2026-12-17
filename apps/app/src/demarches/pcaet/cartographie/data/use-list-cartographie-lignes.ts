'use client';

import { useQuery } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';

export type CartographieLigne =
  RouterOutput['demarches']['pcaet']['cartographie']['listLignes']['lignes'][number];

export const useListCartographieLignes = ({
  collectiviteId,
  enabled = true,
}: {
  collectiviteId: number;
  enabled?: boolean;
}) => {
  const trpc = useTRPC();

  const { data, isLoading } = useQuery(
    trpc.demarches.pcaet.cartographie.listLignes.queryOptions(
      { collectiviteId },
      { enabled }
    )
  );

  return {
    lignes: data?.lignes ?? [],
    regions: data?.regions ?? [],
    canMutate: data?.canMutate ?? false,
    isLoading,
  };
};
