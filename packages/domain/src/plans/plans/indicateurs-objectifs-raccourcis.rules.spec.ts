import { describe, expect, it } from 'vitest';
import {
  filterByRaccourcis,
  matchRaccourci,
} from './indicateurs-objectifs-raccourcis.rules';

const contexte = { userId: 'moi', horizon: 2030, anneeCourante: 2026 };

const indicateur = (
  partial: Partial<Parameters<typeof matchRaccourci>[0]> = {}
): Parameters<typeof matchRaccourci>[0] => ({
  favori: false,
  resultats: null,
  objectifs: [],
  departDepot: null,
  piloteUserIds: [],
  ...partial,
});

const avecResultats = (
  points: [number, number][],
  objectifs: [number, number][]
) =>
  indicateur({
    resultats: {
      points: points.map(([annee, valeur]) => ({
        dateValeur: `${annee}-01-01`,
        valeur,
        source: { type: 'collectivite' },
      })),
    },
    objectifs: objectifs.map(([annee, valeur]) => ({ annee, valeur })),
  });

describe('matchRaccourci', () => {
  it('« Mes indicateurs » retient ceux dont je suis pilote', () => {
    expect(
      matchRaccourci(
        indicateur({ piloteUserIds: ['moi'] }),
        'mes-indicateurs',
        contexte
      )
    ).toBe(true);
    expect(
      matchRaccourci(
        indicateur({ piloteUserIds: ['autre'] }),
        'mes-indicateurs',
        contexte
      )
    ).toBe(false);
    expect(
      matchRaccourci(
        indicateur({ piloteUserIds: ['moi'] }),
        'mes-indicateurs',
        { ...contexte, userId: null }
      )
    ).toBe(false);
  });

  it('« En retard ou en recul » retient le retard, le recul et l’échéance manquée', () => {
    // 152 → 124 vers 90 en 2030 : 45 % du chemin pour 60 % du temps
    const enRetard = avecResultats(
      [
        [2015, 152],
        [2024, 124],
      ],
      [[2030, 90]]
    );
    const enRecul = avecResultats(
      [
        [2019, 100],
        [2024, 110],
      ],
      [[2030, 50]]
    );
    const aLHeure = avecResultats(
      [
        [2015, 152],
        [2024, 100],
      ],
      [[2030, 90]]
    );
    const echeanceManquee = avecResultats(
      [
        [2015, 152],
        [2024, 124],
      ],
      [[2025, 90]]
    );
    expect(matchRaccourci(enRetard, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(enRecul, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(echeanceManquee, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(aLHeure, 'en-retard', contexte)).toBe(false);
    expect(matchRaccourci(indicateur(), 'en-retard', contexte)).toBe(false);
  });

  it('juge le rythme à l’horizon choisi', () => {
    // 152 → 114 : à l'heure vers 90 en 2030 (61 % du chemin, 60 % du temps),
    // en retard vers 0 en 2050 (25 % du chemin, 26 % du temps)
    const ind = avecResultats(
      [
        [2015, 152],
        [2024, 114],
      ],
      [
        [2030, 90],
        [2050, 0],
      ]
    );
    expect(matchRaccourci(ind, 'en-retard', contexte)).toBe(false);
    expect(
      matchRaccourci(ind, 'en-retard', { ...contexte, horizon: 2050 })
    ).toBe(true);
  });

  it('« Objectif atteint » retient l’objectif atteint, avant ou après l’échéance', () => {
    expect(
      matchRaccourci(
        avecResultats(
          [
            [2015, 152],
            [2024, 80],
          ],
          [[2030, 90]]
        ),
        'objectif-atteint',
        contexte
      )
    ).toBe(true);
    expect(
      matchRaccourci(
        avecResultats(
          [
            [2015, 152],
            [2024, 80],
          ],
          [[2025, 90]]
        ),
        'objectif-atteint',
        contexte
      )
    ).toBe(true);
  });

  it('« Objectif atteint » reconnaît une cible exactement atteinte sans rythme calculable', () => {
    // un seul résultat : départ et dernier sont le même point
    expect(
      matchRaccourci(
        avecResultats([[2025, 90]], [[2030, 90]]),
        'objectif-atteint',
        contexte
      )
    ).toBe(true);
    expect(
      matchRaccourci(
        avecResultats([[2025, 95]], [[2030, 90]]),
        'objectif-atteint',
        contexte
      )
    ).toBe(false);
  });

  it('« À mettre à jour » retient l’indicateur sans résultat ou au dernier résultat trop ancien', () => {
    expect(matchRaccourci(indicateur(), 'a-mettre-a-jour', contexte)).toBe(
      true
    );
    expect(
      matchRaccourci(
        avecResultats([[2023, 1]], []),
        'a-mettre-a-jour',
        contexte
      )
    ).toBe(true);
    expect(
      matchRaccourci(
        avecResultats([[2024, 1]], []),
        'a-mettre-a-jour',
        contexte
      )
    ).toBe(false);
  });

  it('« Sans objectif » et « Favoris »', () => {
    expect(matchRaccourci(indicateur(), 'sans-objectif', contexte)).toBe(true);
    expect(
      matchRaccourci(avecResultats([], [[2030, 1]]), 'sans-objectif', contexte)
    ).toBe(false);
    expect(
      matchRaccourci(indicateur({ favori: true }), 'favoris', contexte)
    ).toBe(true);
  });
});

describe('filterByRaccourcis', () => {
  it('combine les raccourcis : il faut répondre à tous', () => {
    const mien = indicateur({ piloteUserIds: ['moi'] });
    const mienFavori = indicateur({ piloteUserIds: ['moi'], favori: true });
    const favori = indicateur({ favori: true });
    expect(
      filterByRaccourcis(
        [mien, mienFavori, favori],
        ['mes-indicateurs', 'favoris'],
        contexte
      )
    ).toEqual([mienFavori]);
    expect(filterByRaccourcis([mien, favori], [], contexte)).toEqual([
      mien,
      favori,
    ]);
  });
});
