import { actionAvancementColors } from '@/app/app/theme';
import { appLabels } from '@/app/labels/catalog';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { SnapshotJalonEnum } from '@tet/domain/referentiels';
import type { BarSeriesOption } from 'echarts/charts';
import { round } from 'es-toolkit';
import type { SnapshotListItem } from '../use-snapshot';

type SnapshotPoints = Pick<
  SnapshotListItem,
  | 'jalon'
  | 'pointFait'
  | 'pointProgramme'
  | 'pointPasFait'
  | 'pointNonRenseigne'
  | 'pointNonVentile'
  | 'pointPotentiel'
>;

const isPartial = (snapshot: SnapshotPoints) =>
  snapshot.jalon === SnapshotJalonEnum.AUDIT_EXTERNE_PARTIEL;

const getPrecision = (snapshot: SnapshotPoints) =>
  isPartial(snapshot) ? 2 : 1;

type ScoreCategory = {
  name: string;
  color: string;
  points: (snapshot: SnapshotPoints) => number;
};

function getScoreCategories(snapshots: SnapshotPoints[]) {
  const categories: ScoreCategory[] = [
    {
      name: appLabels.avancementFait,
      color: actionAvancementColors.fait,
      points: (snapshot) => snapshot.pointFait,
    },
    {
      name: appLabels.avancementProgramme,
      color: actionAvancementColors.programme,
      points: (snapshot) => snapshot.pointProgramme ?? 0,
    },
    {
      name: appLabels.avancementPasFait,
      color: actionAvancementColors.pas_fait,
      points: (snapshot) => snapshot.pointPasFait ?? 0,
    },
    {
      name: appLabels.nonRenseigne,
      color: actionAvancementColors.non_renseigne,
      points: (snapshot) => snapshot.pointNonRenseigne ?? 0,
    },
  ];
  if (snapshots.some(isPartial)) {
    categories.push({
      name: appLabels.avancementRepartitionInconnue,
      color: actionAvancementColors.non_concerne,
      points: (snapshot) => snapshot.pointNonVentile ?? 0,
    });
  }
  return categories;
}

const computePercentage = (point: number, snapshot: SnapshotPoints) =>
  snapshot.pointPotentiel
    ? round((point / snapshot.pointPotentiel) * 100, getPrecision(snapshot))
    : 0;

const makeScoreSnapshotLabel = (snapshot: SnapshotPoints) => {
  const { pointFait, pointPotentiel } = snapshot;
  const percentage = computePercentage(pointFait, snapshot);
  const precision = getPrecision(snapshot);
  return `{percent|${toLocaleFixed(percentage, precision)}%}\n${toLocaleFixed(
    pointFait,
    precision
  )}/${toLocaleFixed(pointPotentiel, precision)} pts`;
};

export function buildScoreEvolutionSeries(
  snapshots: SnapshotPoints[],
  fontFamily: string
) {
  const categories = getScoreCategories(snapshots);
  return categories.map(
    ({ name, color, points }, index) =>
      ({
        name,
        type: 'bar',
        stack: 'total',
        emphasis: { focus: 'series' },
        itemStyle: { color },
        data: snapshots.map((snapshot) =>
          computePercentage(points(snapshot), snapshot)
        ),
        tooltip: {
          formatter: (params) => {
            if (Array.isArray(params) || typeof params.value !== 'number')
              return '';
            const snapshot = snapshots[params.dataIndex];
            const precision = getPrecision(snapshot);
            const marker =
              typeof params.marker === 'string' ? params.marker : '';
            return `${marker}${name}: ${toLocaleFixed(
              params.value,
              precision
            )}% (${toLocaleFixed(points(snapshot), precision)} pts)`;
          },
        },
        label: {
          show: index === categories.length - 1,
          position: 'top',
          distance: 5,
          formatter: ({ dataIndex }) =>
            makeScoreSnapshotLabel(snapshots[dataIndex]),
          align: 'center',
          fontWeight: 'normal',
          fontFamily,
          fontSize: 14,
          rich: { percent: { fontWeight: 'bold', fontSize: 14 } },
        },
      } satisfies BarSeriesOption)
  );
}
