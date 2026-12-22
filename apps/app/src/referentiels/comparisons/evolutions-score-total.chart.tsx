import { escape as escapeHtml } from 'es-toolkit';
import { appLabels } from '@/app/labels/catalog';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import {
  EChartsOption,
  ReactECharts,
  TOOLBOX_BASE,
} from '@/app/ui/charts/echarts';
import {
  ReferentielId,
  SnapshotJalon,
  SnapshotJalonEnum,
} from '@tet/domain/referentiels';
import { buildScoreEvolutionSeries } from './build-score-evolution-series';
import { theme as importedTheme } from '../../ui/charts/chartsTheme';
import { SnapshotListItem } from '../use-snapshot';
import { hasMixedReferentielVersions } from './has-mixed-referentiel-versions';

const theme = importedTheme;

const sizeConfig = {
  chartSize: {
    sm: { xAxisLabelWidth: 100 },
    lg: { xAxisLabelWidth: 'auto' as const },
  },
} as const;

/**
 * Adjusts the width of the x-axis labels based on the number of snapshots and the size of the chart.
 * The width is fixed for small charts and auto for large charts.
 * @param snapshotsCount - The number of snapshots.
 * @param sizeOptions - The size options.
 * @param chartSize - The size of the chart.
 * @returns The width of the x-axis labels.
 */
const adjustXAxisLabelWidth = (
  snapshotsCount: number,
  sizeOptions: typeof sizeConfig,
  chartSize: 'sm' | 'lg'
) => {
  const SMALL_FIXED_WIDTH = 70;
  const MEDIUM_FIXED_WIDTH = 100;

  if (snapshotsCount > 10) {
    return SMALL_FIXED_WIDTH;
  }
  if (snapshotsCount > 4) {
    return MEDIUM_FIXED_WIDTH;
  }
  return sizeOptions.chartSize[chartSize]?.xAxisLabelWidth;
};

const isAuditOrEMT = (jalon: SnapshotJalon) => {
  return (
    jalon === SnapshotJalonEnum.PRE_AUDIT ||
    jalon === SnapshotJalonEnum.POST_AUDIT ||
    jalon === SnapshotJalonEnum.LABELLISATION_EMT
  );
};

export const ScoreTotalEvolutionsChart = ({
  snapshots: orderedSnapshots,
  referentielId,
  chartSize = 'lg',
  isDownloadable = false,
}: {
  snapshots: SnapshotListItem[];
  referentielId: ReferentielId;
  chartSize: 'sm' | 'lg';
  isDownloadable?: boolean;
}) => {
  const snapshots = [...orderedSnapshots].reverse();
  const showReferentielVersion = hasMixedReferentielVersions(snapshots);

  const nameLabels = snapshots.map((snapshot) => {
    if (!snapshot.nom) {
      return 'Sans nom';
    }
    if (isAuditOrEMT(snapshot.jalon)) {
      return `\u2605 ${snapshot.nom}`;
    }
    return `${snapshot.nom}`;
  });

  const series = buildScoreEvolutionSeries(snapshots, theme.fontFamily);

  const option: EChartsOption = {
    tooltip: {
      trigger: 'item' as const,
      textStyle: {
        fontFamily: theme.fontFamily,
        color: theme.textColor,
      },
    },
    legend: {
      data: series.map(({ name }) => name).reverse(),
      bottom: 0,
      textStyle: {
        color: theme.textColor,
        fontSize: theme?.axis?.legend?.text?.fontSize,
        fontFamily: theme?.axis?.legend?.text?.fontFamily,
      },
    },
    grid: {
      left: '0%',
      right: '0%',
      bottom: '15%',
      containLabel: true,
    },
    xAxis: [
      {
        type: 'category' as const,
        data: nameLabels,
        // Le typage d'echarts ne déclare que `show` sur l'info-bulle d'un axe,
        // mais le libellé survolé lit bien le `formatter` (avec `tickIndex`).
        tooltip: {
          show: true,
          formatter: (params: { tickIndex: number }) =>
            makeSnapshotTooltip(
              snapshots[params.tickIndex],
              showReferentielVersion
            ),
        } as { show: boolean },
        axisLabel: {
          fontFamily: theme.fontFamily,
          color: theme.textColor,
          fontSize: 14,
          padding: [15, 0, 0, 0],
          interval: 0,
          width: adjustXAxisLabelWidth(snapshots.length, sizeConfig, chartSize),
          overflow: 'break',
        },
        axisTick: {
          show: false,
        },
        axisLine: {
          show: false,
        },
      },
    ],
    yAxis: [
      {
        type: 'value' as const,
        name: '%',
        min: 0,
        // `101` au lieu de `100` théorique pour éviter que echarts fasse disparaître le label
        // lorsque la somme des pourcentages de chaque série qui compose la barre dépasse 100.
        // À cause des arrondis, on a parfois une somme de 100.1% au lieu de 100%.
        max: 101,
        interval: 10,
        axisLabel: {
          formatter: '{value}',
          fontFamily: theme.fontFamily,
        },
        nameTextStyle: {
          fontFamily: theme.fontFamily,
          padding: [0, 0, 0, -30],
        },
      },
    ],
    toolbox: isDownloadable
      ? {
          ...TOOLBOX_BASE,
          top: 1,
          right: 3,
          feature: {
            saveAsImage: {
              ...TOOLBOX_BASE.feature.saveAsImage,
              name: `${referentielId}_referentiel_progression-total`,
            },
          },
        }
      : undefined,
    series,
  };

  return <ReactECharts option={option} style={{ height: 500 }} />;
};

const makeSnapshotTooltip = (
  snapshot: SnapshotListItem,
  showReferentielVersion: boolean
) =>
  [
    `<strong>${escapeHtml(snapshot.nom ?? '')}</strong>`,
    getTextFormattedDate({ date: snapshot.date }),
    isAuditOrEMT(snapshot.jalon)
      ? appLabels.sauvegardeAutomatique
      : snapshot.jalon === SnapshotJalonEnum.DATE_PERSONNALISEE &&
        snapshot.createdByName
      ? appLabels.sauvegardeCreeePar(escapeHtml(snapshot.createdByName))
      : null,
    showReferentielVersion && snapshot.referentielVersion
      ? appLabels.sauvegardeVersionReferentiel(
          escapeHtml(snapshot.referentielVersion)
        )
      : null,
  ]
    .filter(Boolean)
    .join('<br/>');
