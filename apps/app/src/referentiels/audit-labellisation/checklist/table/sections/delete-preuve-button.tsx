'use client';

import { RiDeleteBinLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { useRemovePreuveFromDemande } from '@/app/referentiels/labellisations/use-remove-preuve-from-demande';
import { DeleteConfirmationAlert } from '@/app/collectivites/documents/bibliotheque/delete-confirmation.alert';
import { Button } from '@tet/ui';
import { ReactElement, useState } from 'react';

export const DeletePreuveButton = ({
  preuveId,
}: {
  preuveId: number;
}): ReactElement => {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const { removePreuve } = useRemovePreuveFromDemande();

  return (
    <>
      <Button
        icon={<RiDeleteBinLine />}
        title={appLabels.supprimer}
        onClick={() => setIsConfirmOpen(true)}
        size="xs"
        variant="grey"
      />
      <DeleteConfirmationAlert
        isOpen={isConfirmOpen}
        setIsOpen={setIsConfirmOpen}
        title={appLabels.supprimerDocument}
        message={appLabels.supprimerDocumentMessage}
        onDelete={() => {
          void removePreuve(preuveId);
        }}
      />
    </>
  );
};
