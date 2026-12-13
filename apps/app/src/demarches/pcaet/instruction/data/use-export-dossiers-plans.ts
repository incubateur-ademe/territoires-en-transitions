import {
  useDownloadArchive,
  type DownloadArchive,
} from '@/app/utils/use-download-archive';
import type { DossiersInstructionSelection } from './use-list-dossiers-instruction';

/**
 * L'archive des plans de tous les dossiers que retient la liste, toutes pages
 * confondues : un classeur par dépôt. Le serveur reprend les filtres de la
 * liste et capture l'événement.
 */
export const useExportDossiersPlans = (
  selection: DossiersInstructionSelection
): DownloadArchive =>
  useDownloadArchive({
    mutationKey: ['export-dossiers-plans', selection],
    route: '/demarches/pcaet/exports/dossiers/plans',
    method: 'POST',
    params: selection,
    errorKeysByStatus: { 413: 'EXPORT_TROP_DE_DEPOTS' },
  });
