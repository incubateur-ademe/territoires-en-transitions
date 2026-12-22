'use client';

import { RiExpandDiagonalLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { JSX } from 'react';
import { SousIndicateurRowActionButton } from './sous-indicateur-row-action.button';

type Props = {
  label: string;
  href: string;
};

export const SousIndicateurOpenLink = ({ label, href }: Props): JSX.Element => {
  const actionLabel = appLabels.indicateurSousIndicateurOuvrir({ label });
  return (
    <SousIndicateurRowActionButton
      icon={<RiExpandDiagonalLine />}
      label={actionLabel}
      tooltip={actionLabel}
      href={href}
    />
  );
};
