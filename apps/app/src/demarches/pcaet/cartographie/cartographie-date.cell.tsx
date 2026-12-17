'use client';

import { appLabels } from '@/app/labels/catalog';
import { Icon, Input, TableCell } from '@tet/ui';
import { useState } from 'react';
import { formatJour } from './cartographie.utils';

type Props = {
  date: string | null;
  canEdit: boolean;
  dateRequise: boolean;
  onChange: (date: string) => void;
};

export const CartographieDateCell = ({
  date,
  canEdit,
  dateRequise,
  onChange,
}: Props) => {
  const [saisie, setSaisie] = useState<string | null>(null);

  const onClose = () => {
    const jour = saisie;
    setSaisie(null);
    if (!jour || jour === date) return;
    onChange(jour);
  };

  return (
    <TableCell
      canEdit={canEdit}
      placeholder={appLabels.cartographiePcaetChoisirDate}
      edit={{
        onClose,
        renderOnEdit: () => (
          <Input
            containerClassname="grow border-none"
            className="w-40 border-grey-3 p-1"
            type="date"
            min="1990-01-01"
            max="2100-01-01"
            autoFocus
            value={saisie ?? date ?? ''}
            onChange={(e) => setSaisie(e.target.value)}
          />
        ),
      }}
    >
      {date ? (
        <span className="flex items-baseline gap-2 text-primary-9">
          <Icon icon="calendar-line" size="sm" />
          {formatJour(date)}
        </span>
      ) : (
        dateRequise && (
          <span className="text-sm text-error-1">
            {appLabels.cartographiePcaetDateRequise}
          </span>
        )
      )}
    </TableCell>
  );
};
