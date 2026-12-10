'use client';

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
      icon="expand-diagonal-line"
      label={actionLabel}
      tooltip={actionLabel}
      href={href}
    />
  );
};
