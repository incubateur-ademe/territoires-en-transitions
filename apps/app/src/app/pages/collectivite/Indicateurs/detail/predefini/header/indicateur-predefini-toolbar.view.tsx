import { PermissionOperation } from '@tet/domain/users';
import { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import IndicateurToolbar from '../../header/indicateur-toolbar.view';

type Props = {
  chartInfo?: IndicateurChartInfo;
  hasCollectivitePermission: (permission: PermissionOperation) => boolean;
};

export const IndicateurPredefiniToolbar = ({
  chartInfo,
  hasCollectivitePermission,
}: Props) => (
  <IndicateurToolbar
    chartInfo={chartInfo}
    hasCollectivitePermission={hasCollectivitePermission}
    canDelete={false}
  />
);
