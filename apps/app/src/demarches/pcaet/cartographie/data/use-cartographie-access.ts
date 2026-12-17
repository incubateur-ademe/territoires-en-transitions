'use client';

import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

export const useCartographieAccess = ({
  collectiviteId,
  enabled = true,
}: {
  collectiviteId: number;
  enabled?: boolean;
}) => {
  const trpc = useTRPC();

  const { data, isLoading } = useQuery(
    trpc.demarches.pcaet.cartographie.getAccess.queryOptions(
      { collectiviteId },
      { enabled }
    )
  );

  return {
    canRead: data?.canRead ?? false,
    canMutate: data?.canMutate ?? false,
    isLoading,
  };
};
