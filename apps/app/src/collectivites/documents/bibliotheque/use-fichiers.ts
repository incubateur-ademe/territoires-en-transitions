import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';
import { useCurrentCollectivite } from '@tet/api/collectivites';

const BIBLIOTHEQUE_DISPLAY_LIMIT = 5;

export type BibliothequeDocuments =
  RouterOutput['collectivites']['documents']['listBibliothequeDocuments'];
export type BibliothequeFichierListItem =
  BibliothequeDocuments['items'][number];

export const useFichiers = (search: string) => {
  const { collectiviteId, accesRestreint, hasCollectivitePermission } =
    useCurrentCollectivite();
  // Même droit que CollectiviteDocumentsAccessService pour atteindre la bibliothèque.
  const canRead = hasCollectivitePermission(
    accesRestreint
      ? 'collectivites.documents.read_confidentiel'
      : 'collectivites.documents.read'
  );
  const trpc = useTRPC();

  const query = useQuery(
    trpc.collectivites.documents.listBibliothequeDocuments.queryOptions(
      { collectiviteId, search, limit: BIBLIOTHEQUE_DISPLAY_LIMIT },
      { placeholderData: keepPreviousData, enabled: canRead }
    )
  );

  return { ...query, canRead, data: canRead ? query.data : undefined };
};
