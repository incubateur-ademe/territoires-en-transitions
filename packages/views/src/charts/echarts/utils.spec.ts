import * as echarts from 'echarts';
import {
  type Dataset,
  listYearTickValues,
  makeLineSeries,
  makeOption,
} from './utils';

const toYears = (tickValues: number[]) =>
  tickValues.map((value) => new Date(value).getUTCFullYear());

const makeLigne = (id: string, years: number[]): Dataset => ({
  id,
  name: id,
  dimensions: ['dateValeurISO', 'valeur'],
  source: years.map((year) => ({
    dateValeurISO: `${year}-01-01T00:00:00.000Z`,
    valeur: 1,
  })),
});

const renderYearLabels = (lignes: Dataset[], width: number) => {
  const years = lignes.flatMap(({ source }) =>
    (source as { dateValeurISO: string }[]).map(({ dateValeurISO }) =>
      Number(dateValeurISO.slice(0, 4))
    )
  );
  const chart = echarts.init(null, null, {
    renderer: 'svg',
    ssr: true,
    width,
    height: 240,
  });
  chart.setOption(
    makeOption({
      option: { dataset: lignes, series: makeLineSeries(lignes) },
      timeAxis: { useUTC: true, tickValues: listYearTickValues(years) },
      disableToolbox: true,
      hideMinMaxLabel: true,
    })
  );
  const svg = chart.renderToSVGString();
  chart.dispose();
  return [...svg.matchAll(/>(\d{4})<\/text>/g)].map(([, year]) => Number(year));
};

describe('listYearTickValues', () => {
  it('garde une graduation par an sur une courte période', () => {
    expect(toYears(listYearTickValues([2019, 2022]))).toEqual([
      2019, 2020, 2021, 2022,
    ]);
  });

  it('espace les graduations quand il y a peu de points sur 15 ans', () => {
    expect(toYears(listYearTickValues([2015, 2030]))).toEqual([
      2015, 2020, 2025, 2030,
    ]);
  });

  it('passe à 10 ans sur une trentaine d’années', () => {
    expect(toYears(listYearTickValues([2019, 2030, 2050]))).toEqual([
      2020, 2030, 2040, 2050,
    ]);
  });

  it('passe à 20 ans sur 60 ans', () => {
    expect(toYears(listYearTickValues([1990, 2012, 2022, 2050]))).toEqual([
      2000, 2020, 2040,
    ]);
  });

  it('gère une seule année et aucune année', () => {
    expect(toYears(listYearTickValues([2016]))).toEqual([2016]);
    expect(listYearTickValues([])).toEqual([]);
  });
});

describe('axe des années rendu par echarts', () => {
  it.each([300, 600])(
    'affiche les années choisies avec deux points sur 15 ans (%i px)',
    (width) => {
      expect(
        renderYearLabels(
          [makeLigne('resultat', [2015]), makeLigne('objectif', [2030])],
          width
        )
      ).toEqual([2015, 2020, 2025, 2030]);
    }
  );

  it('affiche une année tous les 10 ans avec de nombreux points', () => {
    expect(
      renderYearLabels(
        [
          makeLigne('resultat', [2010, 2012, 2014, 2016, 2018, 2020, 2022]),
          makeLigne('objectif', [2030, 2050]),
        ],
        300
      )
    ).toEqual([2010, 2020, 2030, 2040, 2050]);
  });
});
