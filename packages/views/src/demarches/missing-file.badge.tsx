import { viewsLabels } from '../labels/catalog';
import { Icon, Tooltip } from '@tet/ui';
import { ReactElement } from 'react';

export const MissingFileBadge = (): ReactElement => (
  <Tooltip label={viewsLabels.fichierIndisponibleInfo}>
    <div className="shrink-0">
      <Icon icon="error-warning-fill" size="sm" className="text-warning-1" />
      <span className="sr-only">{viewsLabels.fichierIndisponible}</span>
    </div>
  </Tooltip>
);
