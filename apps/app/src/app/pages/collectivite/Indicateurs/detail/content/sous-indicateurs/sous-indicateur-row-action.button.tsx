'use client';

import { Button, IconValue, Tooltip } from '@tet/ui';
import type { JSX } from 'react';

type Props = {
  icon: IconValue;
  label: string;
  tooltip: string;
} & ({ href: string } | { onClick: () => void; isExpanded?: boolean });

export const SousIndicateurRowActionButton = ({
  icon,
  label,
  tooltip,
  ...target
}: Props): JSX.Element => {
  const sharedProps = {
    variant: 'unstyled',
    size: 'xs',
    className: 'flex rounded p-1 text-primary-9 hover:bg-grey-3',
    icon,
    'aria-label': label,
  } as const;
  return (
    <Tooltip label={tooltip}>
      {'href' in target ? (
        <Button {...sharedProps} href={target.href} />
      ) : (
        <Button
          {...sharedProps}
          aria-expanded={target.isExpanded}
          onClick={target.onClick}
        />
      )}
    </Tooltip>
  );
};
