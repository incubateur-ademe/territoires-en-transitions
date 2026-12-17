'use client';

import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

export const useListHistoriqueAvancementPublic = ({
  collectiviteId,
  collectiviteCibleId,
  enabled = true,
}: {
  collectiviteId: number;
  collectiviteCibleId: number;
  enabled?: boolean;
}) => {
  const trpc = useTRPC();

  const { data, isLoading } = useQuery(
    trpc.demarches.pcaet.cartographie.listHistorique.queryOptions(
      { collectiviteId, collectiviteCibleId },
      { enabled }
    )
  );

  return { historique: data ?? [], isLoading };
};
