'use client';

import { RiDeleteBinLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { JSX } from 'react';
import { SousIndicateurRowActionButton } from './sous-indicateur-row-action.button';

type Props = {
  label: string;
  onDelete: () => void;
};

export const SousIndicateurDeleteButton = ({
  label,
  onDelete,
}: Props): JSX.Element => {
  const actionLabel = appLabels.indicateurSousIndicateurSupprimer({ label });
  return (
    <SousIndicateurRowActionButton
      icon={<RiDeleteBinLine />}
      label={actionLabel}
      tooltip={actionLabel}
      onClick={onDelete}
    />
  );
};
