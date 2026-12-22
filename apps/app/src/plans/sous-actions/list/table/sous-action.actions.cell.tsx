import { RiDeleteBinLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { FicheWithRelations } from '@tet/domain/plans';
import { Button, TableCell } from '@tet/ui';
import { useState } from 'react';
import { DeleteSousActionModal } from '../../delete-sous-action.modal';

type Props = {
  sousAction: FicheWithRelations;
};

export const SousActionActionsCell = ({ sousAction }: Props) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <TableCell className="py-0">
      <Button
        icon={<RiDeleteBinLine />}
        variant="white"
        size="xs"
        className="text-grey-6"
        onClick={() => setIsOpen(true)}
        title={appLabels.sousActionSupprimer}
      />
      <DeleteSousActionModal
        sousAction={sousAction}
        openState={{ isOpen, setIsOpen }}
      />
    </TableCell>
  );
};
