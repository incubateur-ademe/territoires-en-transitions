'use client';

import { appLabels } from '@/app/labels/catalog';
import { Button } from '@tet/ui';
import { useIsPcaetExportEnabled } from '../exports/use-is-pcaet-export-enabled';
import { useExportDossiersIndicateurs } from './data/use-export-dossiers-indicateurs';
import type { DossiersInstructionSelection } from './data/use-list-dossiers-instruction';

/**
 * Les indicateurs de tous les dossiers que retiennent les filtres de la liste,
 * en un classeur. L'événement est capturé par le serveur. Derrière le flag
 * `is-pcaet-export-enabled`, comme les classeurs d'un dépôt.
 */
export const ExportDossiersIndicateursButton = ({
  selection,
  disabled,
}: {
  selection: DossiersInstructionSelection;
  /** Aucun dossier ne passe les filtres : rien à exporter. */
  disabled: boolean;
}) => {
  const isEnabled = useIsPcaetExportEnabled();
  const archive = useExportDossiersIndicateurs(selection);

  if (!isEnabled) {
    return null;
  }

  if (archive.status === 'downloading') {
    return (
      <div className="flex items-center gap-4">
        <span className="text-sm text-grey-8">
          {appLabels.telechargementEnCours}
        </span>
        <Button
          onClick={archive.cancel}
          dataTest="demarches.pcaet.instruction.annuler-export-indicateurs-button"
          icon="close-line"
          variant="outlined"
          size="sm"
        >
          {appLabels.annuler}
        </Button>
      </div>
    );
  }

  return (
    <Button
      icon="download-line"
      size="sm"
      variant="outlined"
      disabled={disabled}
      title={appLabels.instructionListeExporterIndicateursAide}
      onClick={archive.download}
      dataTest="demarches.pcaet.instruction.exporter-indicateurs-button"
    >
      {appLabels.instructionListeExporterIndicateurs}
    </Button>
  );
};
