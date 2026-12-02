import { useQuery } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { getReferentielIdFromActionId } from '@tet/domain/referentiels';

export type MesureAuditStatut =
  RouterOutput['referentiels']['labellisations']['getMesureAuditStatut'];

export const useGetMesureAuditStatut = ({
  mesureId,
  enabled = true,
}: {
  mesureId: string;
  enabled: boolean;
}) => {
  const { collectiviteId, hasReferentielPermission } = useCurrentCollectivite();
  const canRead = hasReferentielPermission(
    'referentiels.read_confidentiel',
    getReferentielIdFromActionId(mesureId)
  );
  const trpc = useTRPC();

  const query = useQuery(
    trpc.referentiels.labellisations.getMesureAuditStatut.queryOptions(
      {
        collectiviteId,
        mesureId,
      },
      { enabled: enabled && canRead, refetchOnMount: 'always' }
    )
  );

  // Une query désactivée peut encore contenir les données de son cache.
  return { ...query, data: canRead && enabled ? query.data : undefined };
};
