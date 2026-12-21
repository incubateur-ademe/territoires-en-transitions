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

  it('« En retard ou en recul » retient la tendance insuffisante, l’éloignement et l’échéance manquée', () => {
    // −2,5/an depuis 2020 : 105 en 2030, l'objectif de 90 n'est pas atteint
    const insuffisante = avecResultats(
      [
        [2020, 130],
        [2022, 125],
        [2024, 120],
      ],
      [[2030, 90]]
    );
    const eloigne = avecResultats(
      [
        [2020, 100],
        [2022, 105],
        [2024, 110],
      ],
      [[2030, 50]]
    );
    // −10/an : l'objectif est atteint avant 2030
    const enBonneVoie = avecResultats(
      [
        [2020, 150],
        [2022, 130],
        [2024, 110],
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
    expect(matchRaccourci(insuffisante, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(eloigne, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(echeanceManquee, 'en-retard', contexte)).toBe(true);
    expect(matchRaccourci(enBonneVoie, 'en-retard', contexte)).toBe(false);
    expect(matchRaccourci(indicateur(), 'en-retard', contexte)).toBe(false);
  });

  it('« En retard ou en recul » écarte l’indicateur sans tendance calculable', () => {
    // deux résultats seulement dans la fenêtre : la carte n'a pas de verdict
    expect(
      matchRaccourci(
        avecResultats(
          [
            [2022, 130],
            [2024, 128],
          ],
          [[2030, 90]]
        ),
        'en-retard',
        contexte
      )
    ).toBe(false);
  });

  it('juge la tendance à l’horizon choisi', () => {
    // −4/an depuis 2020 : 86 en 2030, en bonne voie vers 90 ; 6 en 2050,
    // insuffisant vers 0
    const ind = avecResultats(
      [
        [2020, 126],
        [2022, 118],
        [2024, 110],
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

  it('« Objectif atteint » suit la tendance quand elle se calcule', () => {
    expect(
      matchRaccourci(
        avecResultats(
          [
            [2020, 120],
            [2022, 100],
            [2024, 85],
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
            [2020, 130],
            [2022, 125],
            [2024, 120],
          ],
          [[2030, 90]]
        ),
        'objectif-atteint',
        contexte
      )
    ).toBe(false);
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
