'use client';

import type { GridComponentOption } from 'echarts/components';
import { memo, useMemo } from 'react';
import { ReactECharts } from '../../charts/echarts/react-echarts';
import {
  type Dataset,
  makeLegendData,
  makeLineSeries,
  makeOption,
  makeReferenceSeries,
  type TimeAxisOptions,
} from '../../charts/echarts/utils';
import { makeSegmentSeries } from './make-segment-series';

export type IndicateurChartVariant =
  | 'thumbnail'
  | 'card'
  | 'modal'
  | 'detail'
  | 'export';

export type IndicateurChartSegment = Dataset & {
  stackKey?: string;
  source: { valeur?: number | null }[];
};

const variantToHeight: Record<IndicateurChartVariant, number> = {
  thumbnail: 320,
  card: 240,
  modal: 550,
  detail: 450,
  export: 550,
};

const variantToGrid: Record<IndicateurChartVariant, GridComponentOption> = {
  thumbnail: { bottom: 0, right: '5%' },
  card: { right: '5%' },
  modal: {},
  detail: { left: 32, right: 32, bottom: 80 },
  export: {},
};

export const getIndicateurChartStyle = (variant: IndicateurChartVariant) => ({
  height: variantToHeight[variant],
});

const AUCUN_SEGMENT: IndicateurChartSegment[] = [];
const AUCUNE_REFERENCE: Dataset[] = [];

const getSourceLength = (dataset: Dataset | undefined) =>
  Array.isArray(dataset?.source) ? dataset.source.length : 0;

type IndicateurValeursChartProps = {
  lignes: Dataset[];
  segments?: IndicateurChartSegment[];
  references?: Dataset[];
  unite?: string;
  titre?: string;
  timeAxis?: TimeAxisOptions;
  variant?: IndicateurChartVariant;
  getLegendTooltip?: (name: string) => string;
  onFinished?: () => void;
};

export const IndicateurValeursChart = memo(
  ({
    lignes,
    segments = AUCUN_SEGMENT,
    references = AUCUNE_REFERENCE,
    unite,
    titre,
    timeAxis,
    variant = 'detail',
    getLegendTooltip,
    onFinished,
  }: IndicateurValeursChartProps) => {
    const option = useMemo(() => {
      const dataset = [...lignes, ...segments, ...references];
      const series = [
        ...makeLineSeries(lignes),
        ...makeSegmentSeries(segments).map((series, index) => ({
          ...series,
          stack: segments[index].stackKey,
        })),
        ...makeReferenceSeries(references, variant !== 'thumbnail'),
      ];

      return makeOption({
        option: {
          dataset,
          series,
          grid: variantToGrid[variant],
          title: variant === 'detail' ? { left: 28 } : {},
          legend: {
            show: variant !== 'thumbnail',
            textStyle:
              variant === 'thumbnail' || variant === 'card'
                ? { fontSize: '0.7rem' }
                : {},
            data:
              variant === 'thumbnail'
                ? makeLegendData(makeLineSeries(lignes))
                : makeLegendData(series),
            tooltip: {
              show: getLegendTooltip !== undefined,
              formatter: (params) => getLegendTooltip?.(params.name) ?? '',
            },
          },
        },
        titre,
        unite,
        timeAxis,
        disableToolbox: variant !== 'modal',
        hideMinMaxLabel:
          getSourceLength(dataset[0]) <= 1 && getSourceLength(dataset[1]) <= 1,
      });
    }, [
      lignes,
      segments,
      references,
      unite,
      titre,
      timeAxis,
      variant,
      getLegendTooltip,
    ]);

    const onEvents = useMemo(
      () => (onFinished ? { finished: onFinished } : undefined),
      [onFinished]
    );

    return (
      <ReactECharts
        option={option}
        style={getIndicateurChartStyle(variant)}
        onEvents={onEvents}
      />
    );
  }
);

IndicateurValeursChart.displayName = 'IndicateurValeursChart';
