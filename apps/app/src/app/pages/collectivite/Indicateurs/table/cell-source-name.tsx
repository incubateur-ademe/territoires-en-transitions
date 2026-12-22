import { appLabels } from '@/app/labels/catalog';
import { getIndicateurPeriodPresentation } from '@/app/indicateurs/valeurs/indicateur-period-presentation';
import { SeriesLineSymbol } from '@/app/ui/charts/series-line.symbol';
import { Icon, TableHeaderCell } from '@tet/ui';
import type { ReactNode } from 'react';
import { PreparedData } from '../data/prepare-data';
import { DataSourceTooltip } from '../Indicateur/detail/DataSourceTooltip';
import { SourceType } from '../types';
import { useIndicateurChart } from '../detail/context/indicateur-chart.context';

/** Affiche le nom d'une source de données. */
export const CellSourceName = ({
  source,
  type,
  toggle,
}: {
  source: Omit<PreparedData['sources'][number], 'valeurs'>;
  type: SourceType;
  toggle?: ReactNode;
}) => {
  const {
    chartInfo: { getColorBySourceId, getSourceLabel },
  } = useIndicateurChart();
  const metadonnee = source.metadonnees?.[0];
  const isLocal = source.source === 'collectivite';
  const lineType: SourceType = isLocal ? 'resultat' : type;
  const color = getColorBySourceId(source.source, lineType);
  const label = isLocal
    ? appLabels.sourceCollectivite
    : getSourceLabel(
        source.source,
        metadonnee?.producteur || source.libelle,
        type
      );

  return (
    <TableHeaderCell
      scope="row"
      className="border-b border-r border-primary-4 align-middle font-bold text-sm"
    >
      <div className="flex items-center min-w-72 gap-2">
        {toggle}
        <SeriesLineSymbol
          color={color}
          variant={lineType === 'objectif' ? 'dashed' : 'solid'}
        />
        <span className="min-w-0 flex-1">
          {source.periodiciteSource
            ? appLabels.indicateurSourcePeriodicite(
                label,
                [
                  getIndicateurPeriodPresentation(source.periodiciteSource)
                    .label,
                  metadonnee?.nomDonnees,
                  metadonnee?.dateVersion,
                  metadonnee
                    ? appLabels.indicateurSourceVersion(metadonnee.id)
                    : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')
              )
            : label}
        </span>
        {!!metadonnee && (
          <DataSourceTooltip
            nomSource={source.libelle}
            metadonnee={metadonnee}
            calculAuto={source.calculAuto}
          >
            <Icon icon="information-line" className="shrink-0 text-primary" />
          </DataSourceTooltip>
        )}
      </div>
    </TableHeaderCell>
  );
};
