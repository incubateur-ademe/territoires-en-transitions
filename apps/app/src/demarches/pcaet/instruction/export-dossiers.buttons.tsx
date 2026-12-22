'use client';

import { RiCloseLine, RiDownloadLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { DownloadArchive } from '@/app/utils/use-download-archive';
import { Button } from '@tet/ui';
import { useIsPcaetExportEnabled } from '../exports/use-is-pcaet-export-enabled';
import { useExportDossiersIndicateurs } from './data/use-export-dossiers-indicateurs';
import { useExportDossiersPlans } from './data/use-export-dossiers-plans';
import type { DossiersInstructionSelection } from './data/use-list-dossiers-instruction';

/**
 * Les exports de tous les dossiers que retiennent les filtres de la liste : les
 * indicateurs en un classeur, les plans en une archive. Les événements sont
 * capturés par le serveur. Derrière le flag `is-pcaet-export-enabled`, comme
 * les classeurs d'un dépôt.
 */
export const ExportDossiersButtons = ({
  selection,
  disabled,
}: {
  selection: DossiersInstructionSelection;
  /** Aucun dossier ne passe les filtres : rien à exporter. */
  disabled: boolean;
}) => {
  const isEnabled = useIsPcaetExportEnabled();
  const indicateurs = useExportDossiersIndicateurs(selection);
  const plans = useExportDossiersPlans(selection);

  if (!isEnabled) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ExportDossiersButton
        archive={indicateurs}
        disabled={disabled}
        label={appLabels.instructionListeExporterIndicateurs}
        title={appLabels.instructionListeExporterIndicateursAide}
        dataTest="demarches.pcaet.instruction.exporter-indicateurs-button"
        cancelDataTest="demarches.pcaet.instruction.annuler-export-indicateurs-button"
      />
      <ExportDossiersButton
        archive={plans}
        disabled={disabled}
        label={appLabels.instructionListeExporterPlans}
        title={appLabels.instructionListeExporterPlansAide}
        dataTest="demarches.pcaet.instruction.exporter-plans-button"
        cancelDataTest="demarches.pcaet.instruction.annuler-export-plans-button"
      />
    </div>
  );
};

const ExportDossiersButton = ({
  archive,
  disabled,
  label,
  title,
  dataTest,
  cancelDataTest,
}: {
  archive: DownloadArchive;
  disabled: boolean;
  label: string;
  title: string;
  dataTest: string;
  cancelDataTest: string;
}) => {
  if (archive.status === 'downloading') {
    return (
      <div className="flex items-center gap-4">
        <span className="text-sm text-grey-8">
          {appLabels.telechargementEnCours}
        </span>
        <Button
          onClick={archive.cancel}
          dataTest={cancelDataTest}
          icon={<RiCloseLine />}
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
      icon={<RiDownloadLine />}
      size="sm"
      variant="outlined"
      disabled={disabled}
      title={title}
      onClick={archive.download}
      dataTest={dataTest}
    >
      {label}
    </Button>
  );
};
