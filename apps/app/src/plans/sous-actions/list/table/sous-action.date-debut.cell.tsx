import { appLabels } from '@/app/labels/catalog';
import { format, isEqual, isValid } from 'date-fns';
import { useState } from 'react';

import { FicheWithRelations } from '@tet/domain/plans';
import { Icon, Input, TableCell } from '@tet/ui';
import { useCanEditSousAction } from '../../data/use-can-edit-sous-action';
import { useUpdateSousAction } from '../../data/use-update-sous-action';

type Props = {
  sousAction: FicheWithRelations;
};

const toInputDate = (date: string | null | undefined) =>
  date ? format(new Date(date), 'yyyy-MM-dd') : undefined;

export const SousActionDateDebutCell = ({ sousAction }: Props) => {
  const canUpdate = useCanEditSousAction(sousAction);
  const { mutate: updateSousAction } = useUpdateSousAction();

  const initialDate = sousAction.dateDebut ?? '';
  const [value, setValue] = useState(initialDate);

  const isValidDate = isValid(new Date(value));
  const hasChanged =
    value !== initialDate && !isEqual(new Date(value), new Date(initialDate));

  return (
    <TableCell
      canEdit={canUpdate}
      edit={{
        onClose: () => {
          if (hasChanged)
            updateSousAction({
              ficheId: sousAction.id,
              ficheFields: { dateDebut: isValidDate ? value : null },
            });
        },
        renderOnEdit: () => (
          <Input
            containerClassname="grow border-none"
            className="w-40 border-grey-3 p-1"
            type="date"
            min="1900-01-01"
            max={toInputDate(sousAction.dateFin) ?? '2100-01-01'}
            autoFocus
            value={toInputDate(value) ?? ''}
            onChange={(e) => setValue(e.target.value)}
          />
        ),
      }}
    >
      {sousAction.dateDebut ? (
        <span className="flex items-baseline gap-2 text-primary-9">
          <Icon icon="calendar-line" size="sm" />
          {format(new Date(sousAction.dateDebut), 'dd/MM/yyyy')}
        </span>
      ) : (
        <div className="text-center text-grey-6">
          {canUpdate ? appLabels.selectionner : ''}
        </div>
      )}
    </TableCell>
  );
};
