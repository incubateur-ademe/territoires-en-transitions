'use client';

import { RiLinkUnlink } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { JSX } from 'react';
import { SousIndicateurRowActionButton } from './sous-indicateur-row-action.button';

type Props = {
  label: string;
  onDetach: () => void;
};

export const SousIndicateurDetachButton = ({
  label,
  onDetach,
}: Props): JSX.Element => (
  <SousIndicateurRowActionButton
    icon={<RiLinkUnlink />}
    label={appLabels.indicateurSousIndicateurDissocier({ label })}
    tooltip={appLabels.indicateurSousIndicateurDissocierInfo}
    onClick={onDetach}
  />
);
