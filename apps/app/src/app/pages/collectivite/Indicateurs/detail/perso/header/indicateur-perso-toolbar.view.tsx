import { PermissionOperation } from '@tet/domain/users';
import { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import { useIndicateurData } from '../../context/indicateur-data.context';
import IndicateurToolbar from '../../header/indicateur-toolbar.view';
import { IndicateurSousIndicateursChartPngExport } from '../../content/sous-indicateurs/indicateur-sous-indicateurs-chart.png-export';

type Props = {
  chartInfo?: IndicateurChartInfo;
  hasCollectivitePermission: (permission: PermissionOperation) => boolean;
};

export const IndicateurPersoToolbar = ({
  chartInfo,
  hasCollectivitePermission,
}: Props) => {
  const { indicateur } = useIndicateurData();
  const hasSousIndicateurs = indicateur.enfants.length > 0;

  return (
    <IndicateurToolbar
      chartInfo={chartInfo}
      hasCollectivitePermission={hasCollectivitePermission}
      canDelete
      renderPngExport={
        hasSousIndicateurs
          ? ({ onDone }) => (
              <IndicateurSousIndicateursChartPngExport
                indicateurId={indicateur.id}
                unite={indicateur.unite}
                periodicite={indicateur.periodicite}
                title={indicateur.titre}
                onDone={onDone}
              />
            )
          : undefined
      }
    />
  );
};
