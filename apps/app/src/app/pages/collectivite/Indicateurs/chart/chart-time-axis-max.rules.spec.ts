import { describe, expect, it } from 'vitest';
import { toTimeAxisMax } from './chart-time-axis-max.rules';

const toValeurs = (years: readonly (number | [number, null])[]) =>
  years.map((year) =>
    Array.isArray(year)
      ? { dateValeurISO: `${year[0]}-01-01T00:00:00.000Z`, valeur: year[1] }
      : { dateValeurISO: `${year}-01-01T00:00:00.000Z`, valeur: 10 }
  );

const toSource = (years: readonly (number | [number, null])[]) => ({
  valeurs: toValeurs(years),
});

const toSegment = (
  type: 'resultat' | 'objectif',
  years: readonly number[]
) => ({ source: { type, valeurs: toValeurs(years) } });

describe('toTimeAxisMax', () => {
  it('arrête l’axe cinq ans après la dernière année où un résultat est disponible', () => {
    expect(
      toTimeAxisMax({ resultats: { sources: [toSource([2005, 2018, 2022])] } })
    ).toBe(Date.UTC(2027, 0, 1));
  });

  it('prend la dernière année parmi toutes les sources de résultats', () => {
    expect(
      toTimeAxisMax({
        resultats: {
          sources: [toSource([2005, 2018]), toSource([2010, 2023])],
        },
      })
    ).toBe(Date.UTC(2028, 0, 1));
  });

  it('ignore une année sans valeur', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [toSource([2020, [2030, null]])] },
      })
    ).toBe(Date.UTC(2025, 0, 1));
  });

  it('compte les objectifs : l’axe s’arrête cinq ans après la dernière année avec un résultat ou un objectif', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [toSource([2022])] },
        objectifs: { sources: [toSource([2030, 2050])] },
      })
    ).toBe(Date.UTC(2055, 0, 1));
  });

  it('ignore un objectif sans valeur', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [toSource([2022])] },
        objectifs: { sources: [toSource([2030, [2050, null]])] },
      })
    ).toBe(Date.UTC(2035, 0, 1));
  });

  it('borne l’axe sur les objectifs quand il n’y a aucun résultat', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [] },
        objectifs: { sources: [toSource([2030])] },
      })
    ).toBe(Date.UTC(2035, 0, 1));
  });

  it('compte les segments empilés, qu’ils soient de résultats ou d’objectifs', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [toSource([2015])] },
        segments: [
          toSegment('resultat', [2021]),
          toSegment('objectif', [2040]),
        ],
      })
    ).toBe(Date.UTC(2045, 0, 1));
  });

  it('compte les références tracées : cible, seuil et objectifs de référence', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [toSource([2018])] },
        references: [
          { source: toValeurs([2026]) },
          { source: toValeurs([2030, 2050]) },
        ],
      })
    ).toBe(Date.UTC(2055, 0, 1));
  });

  it('borne l’axe sur la cible quand elle est la seule valeur tracée', () => {
    expect(
      toTimeAxisMax({
        resultats: { sources: [] },
        references: [{ source: toValeurs([2026]) }],
      })
    ).toBe(Date.UTC(2031, 0, 1));
  });

  it('ne borne pas l’axe quand aucune valeur n’est disponible', () => {
    expect(
      toTimeAxisMax({ resultats: { sources: [toSource([[2020, null]])] } })
    ).toBeUndefined();
    expect(toTimeAxisMax({ resultats: { sources: [] } })).toBeUndefined();
  });
});
