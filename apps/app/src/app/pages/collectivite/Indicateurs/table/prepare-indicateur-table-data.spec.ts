import { describe, expect, it } from 'vitest';
import type { IndicateurPeriodeData } from '../data/prepare-indicateur-periode-data';
import { prepareIndicateurTableData } from './prepare-indicateur-table-data';

type Source = IndicateurPeriodeData['sources'][number];

const toSource = (source: string, metadonneeId: number): Source =>
  ({
    source,
    valeurs: [],
    metadonnees: [{ id: metadonneeId }],
  } as unknown as Source);

const toData = (sources: Source[]): IndicateurPeriodeData =>
  ({
    sources,
    periodes: [],
    valeursExistantes: [],
  } as unknown as IndicateurPeriodeData);

const EMPTY = toData([]);

describe('prepareIndicateurTableData : ordre des sources', () => {
  it("place la donnée de la collectivité avant les autres sources, quel que soit l'ordre reçu", () => {
    const { sources } = prepareIndicateurTableData(
      toData([toSource('insee', 1), toSource('collectivite', 2)]),
      EMPTY
    );

    expect(sources.map(({ source }) => source.source)).toEqual([
      'collectivite',
      'insee',
    ]);
  });

  it("garde l'ordre reçu entre les autres sources", () => {
    const { sources } = prepareIndicateurTableData(
      toData([
        toSource('snbc', 1),
        toSource('insee', 2),
        toSource('collectivite', 3),
        toSource('citepa', 4),
      ]),
      EMPTY
    );

    expect(sources.map(({ source }) => source.source)).toEqual([
      'collectivite',
      'snbc',
      'insee',
      'citepa',
    ]);
  });

  it('place la collectivité en premier même quand elle ne vient que des objectifs', () => {
    const { sources } = prepareIndicateurTableData(
      toData([toSource('insee', 1)]),
      toData([toSource('collectivite', 2)])
    );

    expect(sources.map(({ source }) => source.source)).toEqual([
      'collectivite',
      'insee',
    ]);
  });
});
