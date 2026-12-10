'use client';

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
    icon="link-unlink"
    label={appLabels.indicateurSousIndicateurDissocier({ label })}
    tooltip={appLabels.indicateurSousIndicateurDissocierInfo}
    onClick={onDetach}
  />
);
