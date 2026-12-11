import {
  useDownloadArchive,
  type DownloadArchive,
} from '@/app/utils/use-download-archive';
import type { DossiersInstructionSelection } from './use-list-dossiers-instruction';

/**
 * Le classeur des indicateurs de tous les dossiers que retient la liste,
 * toutes pages confondues. Le serveur reprend les filtres de la liste et
 * capture l'événement : un seul pour l'export, pas un par dossier.
 */
export const useExportDossiersIndicateurs = (
  selection: DossiersInstructionSelection
): DownloadArchive =>
  useDownloadArchive({
    mutationKey: ['export-dossiers-indicateurs', selection],
    route: '/demarches/pcaet/exports/dossiers/indicateurs',
    method: 'POST',
    params: selection,
    errorKeysByStatus: { 413: 'EXPORT_TROP_DE_DEPOTS' },
  });
