import { preset } from '@tet/ui';
import type { LineSeriesOption } from 'echarts/charts';
import type {
  DatasetComponentOption,
  LegendComponentOption,
} from 'echarts/components';
import { getChartFontFamily } from './constants';
import { EChartsOption } from './react-echarts';

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;
const DAY_IN_MILLISECONDS = 24 * HOUR_IN_MILLISECONDS;

// Bounds for ECharts' automatic tick selection, preserved for existing charts.
const DEFAULT_TIME_AXIS_MIN_INTERVAL =
  304 * DAY_IN_MILLISECONDS + 4 * HOUR_IN_MILLISECONDS;
const DEFAULT_TIME_AXIS_MAX_INTERVAL = 3650 * DAY_IN_MILLISECONDS;

// pour formater les chiffres
const NumFormat = Intl.NumberFormat('fr', { maximumFractionDigits: 3 });

// icône bouton "télécharger"
const DOWNLOAD_ICON =
  'path://M11 22S23 22 23 22 23 23.33 23 23.33 11 23.33 11 23.33 11 22 11 22ZM17.67 15.33S22.33 15.33 22.33 15.33 17 20.67 17 20.67 11.67 15.33 11.67 15.33 16.33 15.33 16.33 15.33 16.33 10 16.33 10 17.67 10 17.67 10 17.67 15.33 17.67 15.33Z';

// texture pour les surfaces "objectif"
const DOTTED_AREA: LineSeriesOption['itemStyle'] = {
  decal: {
    symbol: 'circle',
    symbolSize: 0.3,
    dashArrayX: [
      [18, 18],
      [0, 18, 18, 0],
    ],
    dashArrayY: [9, 0],
  },
};

export type Dataset = DatasetComponentOption & {
  color?: string;
  typeSource?: string;
};

// formate une date pour un axe `type='time'`
export const getAnnee = (date?: Date | string) => {
  const annee = getYear(date);
  return {
    annee,
    anneeISO: getAnneeISO(annee),
  };
};

export const getYear = (date?: Date | string | number) =>
  new Date(date || Date.now()).getFullYear();
const getAnneeISO = (annee: number) => `${annee}-01-01T00:00:00.000Z`;

// indique si les valeurs d'une série sont tantôt positives, tantôt négatives
const hasSignChange = (ds: Dataset) => {
  const values = Array.isArray(ds.source)
    ? (ds.source as unknown[])
        .map((point) =>
          point && typeof point === 'object' && 'y' in point
            ? point.y
            : undefined
        )
        .filter((y): y is number => typeof y === 'number')
    : [];
  return values.some((y) => y > 0) && values.some((y) => y < 0);
};

// génère le paramétrage de séries de données sous forme de surfaces empilées
//
// Les séries qui changent de signe sont placées en bas de la pile : avec la
// stratégie d'empilement par défaut d'ECharts ('samesign'), une valeur positive
// s'empile sur le cumul positif et une valeur négative sous le cumul négatif.
// En haut de la pile, la base d'une telle série sauterait donc du sommet de la
// pile positive au bas de la pile négative (pic visuel) ; en bas, elle reste à 0.
// Pour garder l'ordre des datasets dans la légende, voir `makeLegendDataInDatasetOrder`.
export const makeStackedSeries = (dataset: Dataset[]): LineSeriesOption[] =>
  [...dataset]
    .sort((a, b) => Number(hasSignChange(b)) - Number(hasSignChange(a)))
    .map((ds) => ({
    datasetId: ds.id,
    name: ds.name,
    color: ds.color,
    type: 'line',
    smooth: true,
    emphasis: {
      focus: 'series',
      areaStyle: {
        opacity: 0.9,
        shadowColor: 'rgba(0, 0, 0, 0.3)',
        shadowBlur: 2,
      },
    },
    stack: 'total',
    symbol: 'none',
    areaStyle: {},
    itemStyle: ds.typeSource === 'objectif' ? DOTTED_AREA : undefined,
    lineStyle: { width: 0 },
  }));

const estLignePointillee = ({ id }: { id?: string | number }) =>
  typeof id !== 'string' || !id.startsWith('resultat');

// génère le paramétrage de séries de données sous forme de lignes
export const makeLineSeries = (dataset: Dataset[]): LineSeriesOption[] =>
  dataset.map((ds) => ({
    id: ds.id,
    datasetId: ds.id,
    name: ds.name,
    color: ds.color,
    type: 'line',
    smooth: true,
    emphasis: { focus: 'series' },
    symbol: ds.id === 'trajectoire' ? 'none' : 'circle',
    symbolSize: ds.id?.toString().startsWith('resultat') ? 8 : 4,
    lineStyle: estLignePointillee(ds)
      ? { type: 'dashed', width: 2 }
      : { width: 2 },
  }));

// génère le paramétrage des séries pour les valeurs de référence (cible/seuil/objectifs)
export const makeReferenceSeries = (
  dataset: Dataset[],
  showMarkLineLabel: boolean
): LineSeriesOption[] =>
  dataset.map((ds) => ({
    id: ds.id,
    datasetId: ds.id,
    name: ds.name,
    color: ds.color,
    type: 'line',
    smooth: true,
    emphasis: { focus: 'series' },
    symbol: ds.id === 'cible-objectifs' ? 'circle' : 'none',
    lineStyle: { type: 'dotted', width: 2 },
    animation: false,
    markLine:
      ds.source?.length === 1
        ? {
            animation: false,
            silent: true,
            label: {
              show: showMarkLineLabel,
              formatter: (params) =>
                typeof params.value === 'number'
                  ? NumFormat.format(params.value)
                  : '',
            },
            symbol: 'none',
            lineStyle: { width: 2, type: 'dotted' },
            data: [{ type: 'max' }],
          }
        : undefined,
  }));

// génère le paramétrage des données de la légende à partir des paramètres des lignes
export const makeLegendData = (
  series: LineSeriesOption[]
): LegendComponentOption['data'] =>
  series.map((serie) =>
    serie.stack
      ? (serie.name as string)
      : {
          name: serie.name as string,
          icon: 'line',
          itemStyle: Object.assign(
            {
              borderColor: serie.color as string,
              borderWidth: 2,
            },
            serie.id?.toString().startsWith('cible') || serie.id === 'seuil'
              ? { borderType: 'dotted' as const }
              : estLignePointillee(serie)
              ? { borderDashOffset: 1, borderType: 'dashed' as const }
              : { borderType: 'solid' as const }
          ),
        }
  );

// génère les données de la légende dans l'ordre des datasets, indépendamment
// de l'ordre des séries (qui peut être modifié pour l'empilement)
export const makeLegendDataInDatasetOrder = (
  series: LineSeriesOption[],
  dataset: Dataset[]
): LegendComponentOption['data'] => {
  const datasetIndex = (serie: LineSeriesOption) => {
    const index = dataset.findIndex(
      (ds) => ds.id !== undefined && ds.id === serie.datasetId
    );
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return makeLegendData(
    [...series].sort((a, b) => datasetIndex(a) - datasetIndex(b))
  );
};

export type TimeAxisOptions = {
  useUTC?: boolean;
  minInterval?: number;
  maxInterval?: number;
  tickValues?: number[];
  formatter?: (value: number) => string;
  axisPointerFormatter?: (value: number) => string;
};

const YEAR_TICK_STEPS = [1, 2, 5, 10, 20, 50];
const MAX_YEAR_TICK_INTERVALS = 5;

export const listYearTickValues = (years: number[]): number[] => {
  if (years.length === 0) return [];
  const first = Math.min(...years);
  const last = Math.max(...years);
  const step =
    YEAR_TICK_STEPS.find(
      (candidate) => candidate * MAX_YEAR_TICK_INTERVALS >= last - first
    ) ?? YEAR_TICK_STEPS[YEAR_TICK_STEPS.length - 1];
  const tickValues: number[] = [];
  for (let year = Math.ceil(first / step) * step; year <= last; year += step) {
    tickValues.push(Date.UTC(year, 0, 1));
  }
  return tickValues;
};

type OptionsProps = {
  option: EChartsOption;
  titre?: string;
  unite?: string;
  timeAxis?: TimeAxisOptions;
  disableToolbox?: boolean;
  hideMinMaxLabel?: boolean;
};

// configure la toolbox pour les graphiques (bouton télécharger)
export const getToolboxBase = () => {
  const { colors } = preset.theme.extend;
  return {
    borderType: 'solid',
    borderWidth: 0.5,
    borderColor: colors.primary.DEFAULT,
    borderRadius: 8,
    padding: 10,
    iconStyle: {
      color: colors.primary.DEFAULT,
      borderWidth: 0,
    },
    emphasis: {
      iconStyle: {
        textBackgroundColor: '#222',
        textFill: '#fff',
        textBorderRadius: 3,
        textPadding: [5, 8],
        color: colors.primary.DEFAULT,
      },
    },
    feature: {
      saveAsImage: {
        title: 'Télécharger',
        name: undefined,
        icon: DOWNLOAD_ICON,
      },
    },
  } as const;
};

// génère le paramétrage du graphe
export const makeOption = ({
  option = {},
  titre,
  unite,
  timeAxis,
  disableToolbox = false,
  hideMinMaxLabel = false,
}: OptionsProps): EChartsOption => {
  const { colors } = preset.theme.extend;
  const toolboxBase = getToolboxBase();
  const optionsToAvoidParentOverflowClippingRules = {
    appendToBody: true,
    confine: true,
  };
  const {
    grid: customGrid,
    legend: customLegend,
    title: customTitle,
    tooltip: customTooltip,
    ...otherOptions
  } = option;

  return {
    ...(timeAxis?.useUTC !== undefined && { useUTC: timeAxis.useUTC }),
    textStyle: {
      fontFamily: getChartFontFamily(),
    },
    grid: {
      left: '1%',
      right: '3%',
      top: '12%',
      bottom: '12%',
      containLabel: true,
      ...customGrid,
    },
    legend: {
      icon: 'roundRect',
      itemGap: 14,
      itemHeight: 12,
      itemWidth: 18,
      bottom: 0,
      textStyle: {
        color: colors.primary['9'],
        fontWeight: 500,
        fontSize: 14,
        lineHeight: 20,
      },
      data:
        option?.series && Array.isArray(option?.series)
          ? makeLegendData(option.series as LineSeriesOption[])
          : undefined,
      ...customLegend,
    },
    xAxis: {
      type: 'time',
      splitLine: { show: true, lineStyle: { opacity: 0.5 } },
      maxInterval: timeAxis?.maxInterval ?? DEFAULT_TIME_AXIS_MAX_INTERVAL,
      minInterval: timeAxis?.minInterval ?? DEFAULT_TIME_AXIS_MIN_INTERVAL,
      ...(timeAxis?.tickValues && {
        axisTick: { customValues: timeAxis.tickValues },
      }),
      axisLabel: {
        formatter: timeAxis?.formatter ?? '{yyyy}',
        color: colors.primary['9'],
        ...(timeAxis?.tickValues
          ? { customValues: timeAxis.tickValues }
          : {
              showMinLabel: !hideMinMaxLabel,
              showMaxLabel: !hideMinMaxLabel,
            }),
        margin: 15,
      },
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: {
        color: colors.primary['9'],
        formatter: (value: number) => NumFormat.format(value),
      },
    },
    title: {
      text: titre,
      subtext: unite,
      itemGap: titre ? 15 : 0,
      textStyle: {
        color: colors.primary['9'],
      },
      subtextStyle: {
        color: colors.grey['6'],
        fontWeight: 500,
      },
      ...customTitle,
    },
    tooltip: {
      trigger: 'axis',
      order: 'valueDesc',
      ...optionsToAvoidParentOverflowClippingRules,
      axisPointer: {
        type: 'cross',
        label: {
          backgroundColor: '#6a7985',
          formatter: (params) =>
            params.axisDimension === 'x'
              ? (timeAxis?.axisPointerFormatter ?? timeAxis?.formatter)?.(
                  Number(params.value)
                ) ?? new Date(params.value).getFullYear().toString()
              : NumFormat.format(params.value as number),
        },
      },
      valueFormatter: (value) => NumFormat.format(value as number),
      ...customTooltip,
    },
    toolbox: !disableToolbox
      ? {
          ...toolboxBase,
          top: 1,
          right: '3%',
          feature: {
            saveAsImage: {
              ...toolboxBase.feature.saveAsImage,
              name: titre,
            },
          },
        }
      : undefined,
    ...otherOptions,
  };
};
