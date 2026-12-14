import {
  getContourSupra,
  getLibelleLienPcaet,
  getMentionCouverture,
  NATURES_SUPRA_PCAET,
} from './vue-nationale-supra.rules';
import type { VueNationaleContour } from './vue-nationale-carte.rules';

const carre = (ouest: number, sud: number): VueNationaleContour => ({
  type: 'Polygon',
  coordinates: [
    [
      [ouest, sud],
      [ouest + 1, sud],
      [ouest + 1, sud + 1],
      [ouest, sud + 1],
      [ouest, sud],
    ],
  ],
});

const aretes = (lignes: [number, number][][]) =>
  lignes
    .flatMap((ligne) =>
      ligne.slice(1).map((b, i) => {
        const [ka, kb] = [ligne[i].join(','), b.join(',')];
        return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      })
    )
    .sort();

describe('NATURES_SUPRA_PCAET', () => {
  it('liste les PETR, pôles et syndicats, sans les EPCI-FP', () => {
    expect([...NATURES_SUPRA_PCAET].sort()).toEqual(
      ['PETR', 'POLEM', 'SIVOM', 'SIVU', 'SMF', 'SMO'].sort()
    );
  });
});

describe('getLibelleLienPcaet', () => {
  it.each([
    ['PETR', 'Voir le PCAET du PETR'],
    ['POLEM', 'Voir le PCAET du pôle métropolitain'],
    ['SMO', 'Voir le PCAET du syndicat mixte'],
    ['SIVOM', 'Voir le PCAET du syndicat intercommunal'],
  ] as const)('porteur %s : « %s »', (nature, libelle) => {
    expect(getLibelleLienPcaet({ nature })).toBe(libelle);
  });

  it('« Voir le PCAET » pour un PCAET propre ou une nature inconnue', () => {
    expect(getLibelleLienPcaet(null)).toBe('Voir le PCAET');
    expect(getLibelleLienPcaet({ nature: 'CC' })).toBe('Voir le PCAET');
    expect(getLibelleLienPcaet({ nature: null })).toBe('Voir le PCAET');
  });
});

describe('getMentionCouverture', () => {
  it('compte les EPCI couvertes', () => {
    expect(getMentionCouverture([{}, {}, {}])).toBe('Couvre 3 EPCI');
    expect(getMentionCouverture([{}])).toBe('Couvre 1 EPCI');
  });

  it('rien pour une EPCI-FP ou un Supra sans EPCI couverte déclarée', () => {
    expect(getMentionCouverture(null)).toBeNull();
    expect(getMentionCouverture([])).toBeNull();
  });
});

describe('getContourSupra', () => {
  it('aucune EPCI couverte avec un contour : pas de contour', () => {
    expect(getContourSupra([])).toBeNull();
  });

  it('une seule EPCI : son propre bord', () => {
    const contour = getContourSupra([carre(0, 0)]);

    expect(contour?.type).toBe('MultiLineString');
    expect(aretes(contour?.coordinates ?? [])).toEqual(
      aretes([
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ])
    );
  });

  it('deux EPCI voisines : l’union, sans la frontière commune', () => {
    const contour = getContourSupra([carre(0, 0), carre(1, 0)]);

    expect(aretes(contour?.coordinates ?? [])).toEqual(
      aretes([
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [2, 1],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ])
    );
    expect(contour?.coordinates).toHaveLength(1);
  });

  it('deux EPCI disjointes et un MultiPolygon : chaque bord reste', () => {
    const contour = getContourSupra([
      carre(0, 0),
      {
        type: 'MultiPolygon',
        coordinates: [
          (carre(5, 5) as { coordinates: [number, number][][] }).coordinates,
        ],
      },
    ]);

    expect(aretes(contour?.coordinates ?? [])).toHaveLength(8);
  });

  it('ferme un anneau non fermé et ignore les arêtes de longueur nulle', () => {
    const contour = getContourSupra([
      {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [0, 0],
            [1, 0],
            [1, 1],
          ],
        ],
      },
    ]);

    expect(aretes(contour?.coordinates ?? [])).toHaveLength(3);
  });
});
