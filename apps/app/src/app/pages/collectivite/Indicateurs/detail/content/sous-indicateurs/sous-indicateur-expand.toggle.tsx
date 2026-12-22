'use client';

import { RiArrowDownSLine, RiArrowRightSLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { JSX } from 'react';
import { SousIndicateurRowActionButton } from './sous-indicateur-row-action.button';

type Props = {
  label: string;
  isExpanded: boolean;
  onToggle: () => void;
};

export const SousIndicateurExpandToggle = ({
  label,
  isExpanded,
  onToggle,
}: Props): JSX.Element => {
  const actionLabel = isExpanded
    ? appLabels.indicateurSousIndicateurReplier({ label })
    : appLabels.indicateurSousIndicateurDeplier({ label });
  return (
    <SousIndicateurRowActionButton
      icon={isExpanded ? <RiArrowDownSLine /> : <RiArrowRightSLine />}
      label={actionLabel}
      tooltip={actionLabel}
      isExpanded={isExpanded}
      onClick={onToggle}
    />
  );
};
