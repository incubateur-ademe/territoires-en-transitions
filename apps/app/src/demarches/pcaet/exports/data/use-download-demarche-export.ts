'use client';

import { useDownloadArchive } from '@/app/utils/use-download-archive';
import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import type {
  DemarcheExportsRef,
  DemarcheExportType,
} from './use-list-demarche-exports';

/**
 * Télécharge un classeur du dépôt. Une seule route : le serveur choisit ce
 * qu'il sert (export figé ou export du jour) et le nom du fichier.
 *
 * Le serveur recalcule la source à chaque téléchargement, le bouton se fie à
 * la liste en cache : une transition faite ailleurs (autre onglet, autre
 * membre) la périme. On la relit donc après chaque téléchargement, abouti ou
 * non, pour que le libellé suive ce que sert le serveur.
 *
 * `onDownloaded` n'est appelé qu'une fois le fichier enregistré : un échec ou
 * une annulation ne compte pas comme un téléchargement.
 */
export const useDownloadDemarcheExport = ({
  dossierRef,
  type,
  onDownloaded,
}: {
  dossierRef: DemarcheExportsRef;
  type: DemarcheExportType;
  onDownloaded?: () => void;
}): { download: () => void; isDownloading: boolean } => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const archive = useDownloadArchive({
    mutationKey: ['download-demarche-export', dossierRef, type],
    route: '/demarches/pcaet/exports/download',
    params: { ...dossierRef, type },
    onSaved: onDownloaded,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: trpc.demarches.pcaet.exports.list.queryKey(dossierRef),
      }),
  });

  return {
    download: () => {
      if (archive.status === 'idle') {
        archive.download();
      }
    },
    isDownloading: archive.status === 'downloading',
  };
};
