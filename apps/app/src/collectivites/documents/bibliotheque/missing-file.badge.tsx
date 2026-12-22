import { RiErrorWarningFill } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Icon, Tooltip } from '@tet/ui';
import { ReactElement } from 'react';

export const MissingFileBadge = (): ReactElement => (
  <Tooltip label={appLabels.fichierIndisponibleInfo}>
    <div className="shrink-0">
      <Icon
        icon={<RiErrorWarningFill />}
        size="sm"
        className="text-warning-1"
      />
      <span className="sr-only">{appLabels.fichierIndisponible}</span>
    </div>
  </Tooltip>
);
