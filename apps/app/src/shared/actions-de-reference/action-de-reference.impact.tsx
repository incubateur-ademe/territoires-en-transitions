'use client';

import { RiLineChartLine } from '@remixicon/react';
import { useLeviersPlaces } from '@/app/collectivites/priorisation-leviers/priorisation-leviers.view/data/use-leviers-places';
import { useLeviersPriorisation } from '@/app/collectivites/priorisation-leviers/priorisation-leviers.view/data/use-leviers-priorisation';
import { appLabels } from '@/app/labels/catalog';
import { DetailedAction } from '@/app/ui/detailed-action/detailed-action.layout';
import type { ActionDeReference } from '@tet/domain/shared';
import { VisibleWhen } from '@tet/ui';
import { JSX, useMemo } from 'react';
import { toLevierImpactLines, toLevierImpacts } from './to-levier-impacts';

const ActionDeReferenceImpactInfo = ({
  action,
}: {
  readonly action: ActionDeReference;
}): JSX.Element => {
  const leviersQuery = useLeviersPriorisation();
  const { places } = useLeviersPlaces(leviersQuery);
  const lines = useMemo(
    () =>
      toLevierImpactLines({
        impacts: toLevierImpacts({ places, levierIds: action.leviers }),
        actionLevierCount: action.leviers.length,
      }),
    [places, action.leviers]
  );

  return (
    <VisibleWhen condition={lines.length > 0}>
      <DetailedAction.Item
        small
        icon={<RiLineChartLine />}
        label={appLabels.actionDeReferenceImpactInfo}
      >
        {lines.map(({ levierId, text }) => (
          <span key={levierId} className="block">
            {text}
          </span>
        ))}
      </DetailedAction.Item>
    </VisibleWhen>
  );
};

export { ActionDeReferenceImpactInfo };
