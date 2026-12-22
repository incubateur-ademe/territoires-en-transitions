'use client';

import { RiCloseLine, RiDownloadLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Button, Event, useEventTracker } from '@tet/ui';
import { useDownloadDossierDocuments } from '../data/use-download-dossier-documents';
import type { DossierInstructionRef } from '../dossier-instruction-ref';

/** Toutes les pièces du dossier en une archive, pour les lire hors ligne. */
export const DownloadDossierDocumentsButton = ({
  dossierRef,
  disabled,
}: {
  dossierRef: DossierInstructionRef;
  /** Aucun fichier déposé : l'archive serait vide. */
  disabled: boolean;
}) => {
  const archiveDownload = useDownloadDossierDocuments(dossierRef);
  const tracker = useEventTracker();

  if (archiveDownload.status === 'downloading') {
    return (
      <div className="flex items-center gap-4">
        <span className="text-sm text-grey-8">
          {appLabels.telechargementEnCours}
        </span>
        <Button
          onClick={archiveDownload.cancel}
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
      disabled={disabled}
      onClick={() => {
        tracker(Event.demarches.pcaet.instructionToutTelecharger, {
          acteur: 'instructeur',
          parSaisine: 'demandeAvisId' in dossierRef,
        });
        archiveDownload.download();
      }}
      dataTest="demarches.pcaet.instruction.documents.tout-telecharger"
    >
      {appLabels.instructionDossierToutTelecharger}
    </Button>
  );
};
