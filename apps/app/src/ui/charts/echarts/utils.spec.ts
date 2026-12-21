import { describe, expect, it } from 'vitest';
import {
  Dataset,
  makeLegendDataInDatasetOrder,
  makeLineSeries,
  makeOption,
  makeStackedSeries,
} from './utils';

const makeDataset = (id: string, values: Array<number | null>): Dataset => ({
  id,
  name: id,
  dimensions: ['x', 'y'],
  source: values.map((y, i) => ({ x: `${2020 + i}-01-01`, y })),
});

const forets = makeDataset('forets', [120, 125, 130]);
const prairies = makeDataset('prairies', [-3, -3, -3]);
const produitsBois = makeDataset('produits-bois', [-7, 2, -10]);
const objectifs = makeDataset('objectifs', [100, 110, 120]);

describe('makeStackedSeries', () => {
  it("conserve l'ordre des datasets quand aucune série ne change de signe", () => {
    const series = makeStackedSeries([forets, prairies]);
    expect(series.map((s) => s.datasetId)).toEqual(['forets', 'prairies']);
  });

  it('place en bas de la pile les séries qui changent de signe', () => {
    const series = makeStackedSeries([forets, prairies, produitsBois]);
    expect(series.map((s) => s.datasetId)).toEqual([
      'produits-bois',
      'forets',
      'prairies',
    ]);
  });

  it('ignore les valeurs nulles et les zéros pour détecter un changement de signe', () => {
    const avecZero = makeDataset('avec-zero', [0, null, -2, -1]);
    const series = makeStackedSeries([forets, avecZero]);
    expect(series.map((s) => s.datasetId)).toEqual(['forets', 'avec-zero']);
  });

  it('ne modifie pas le tableau reçu', () => {
    const dataset = [forets, produitsBois];
    makeStackedSeries(dataset);
    expect(dataset.map((ds) => ds.id)).toEqual(['forets', 'produits-bois']);
  });
});

describe('makeLegendDataInDatasetOrder', () => {
  it("restitue l'ordre des datasets même si l'empilement a réordonné les séries", () => {
    const dataset = [objectifs, forets, prairies, produitsBois];
    const series = [
      ...makeLineSeries([objectifs]),
      ...makeStackedSeries([forets, prairies, produitsBois]),
    ];

    const legend = makeLegendDataInDatasetOrder(series, dataset) ?? [];

    expect(
      legend.map((item) => (typeof item === 'string' ? item : item.name))
    ).toEqual(['objectifs', 'forets', 'prairies', 'produits-bois']);
  });
});

const toXAxis = (max: number | undefined) =>
  (makeOption({ option: {}, timeAxis: { max } }).xAxis ?? {}) as {
    max?: number;
  };

describe('makeOption : borne de l’axe du temps', () => {
  it('borne l’axe des x quand un maximum est fourni', () => {
    expect(toXAxis(Date.UTC(2027, 0, 1)).max).toBe(Date.UTC(2027, 0, 1));
  });

  it('laisse l’axe s’adapter aux données sans maximum', () => {
    expect('max' in toXAxis(undefined)).toBe(false);
  });
});
