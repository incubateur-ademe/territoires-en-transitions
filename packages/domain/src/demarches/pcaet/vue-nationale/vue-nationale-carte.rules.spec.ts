import { describe, expect, it } from 'vitest';
import { PcaetStatutPublicEnum } from './pcaet-statut-public.rules';
import {
  CategorieCarteEnum,
  getCategorieCarte,
  getEmpriseContour,
  getEmpriseTerritoire,
  intersecteEmprise,
  listLignesVisibles,
  TERRITOIRE_HEXAGONE,
  toLignesCarte,
  type VueNationaleEmprise,
  type VueNationaleLigneCarte,
} from './vue-nationale-carte.rules';

const carre = (
  ouest: number,
  sud: number,
  taille = 1
): VueNationaleEmprise => ({
  ouest,
  sud,
  est: ouest + taille,
  nord: sud + taille,
});

const ligne = (
  code: string,
  emprise: VueNationaleEmprise | null,
  region = 'Bretagne'
): VueNationaleLigneCarte => ({
  code,
  nom: code,
  nature: 'CC',
  region,
  departement: null,
  population: null,
  statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
  etapeDemarche: null,
  obligation: null,
  dateAdoption: null,
  dateTransmission: null,
  porteur: null,
  epciCouvertes: null,
  pcaetId: null,
  precedent: null,
  labels: [],
  contour: null,
  contourSupra: null,
  emprise,
});

describe('getCategorieCarte', () => {
  it('un PCAET adopté prime sur l’obligation', () => {
    expect(
      getCategorieCarte({
        statut: PcaetStatutPublicEnum.ADOPTE,
        obligation: 'non_oblige',
      })
    ).toBe(CategorieCarteEnum.ADOPTE);
  });

  it.each([
    [
      PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      CategorieCarteEnum.DEMARCHE_EN_COURS,
    ],
    [PcaetStatutPublicEnum.ARCHIVE, CategorieCarteEnum.ARCHIVE],
  ] as const)('%s prime sur l’obligation', (statut, categorie) => {
    expect(getCategorieCarte({ statut, obligation: 'non_oblige' })).toBe(
      categorie
    );
  });

  it('sans PCAET, une non obligée est grise', () => {
    expect(
      getCategorieCarte({
        statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
        obligation: 'non_oblige',
      })
    ).toBe(CategorieCarteEnum.NON_OBLIGEE);
  });

  it.each(['obligatoire', 'volontaire', null] as const)(
    'sans PCAET, une obligation %s est en pointillés',
    (obligation) => {
      expect(
        getCategorieCarte({
          statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
          obligation,
        })
      ).toBe(CategorieCarteEnum.OBLIGEE_SANS_PCAET);
    }
  );
});

describe('getEmpriseContour', () => {
  it('lit un polygone', () => {
    expect(
      getEmpriseContour({
        type: 'Polygon',
        coordinates: [
          [
            [-4.6, 48.3],
            [-4.3, 48.5],
            [-4.5, 48.4],
          ],
        ],
      })
    ).toEqual({ ouest: -4.6, sud: 48.3, est: -4.3, nord: 48.5 });
  });

  it('lit toutes les parties d’un multipolygone', () => {
    expect(
      getEmpriseContour({
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [1, 1],
              [2, 2],
            ],
          ],
          [
            [
              [5, -1],
              [6, 0],
            ],
          ],
        ],
      })
    ).toEqual({ ouest: 1, sud: -1, est: 6, nord: 2 });
  });

  it('renvoie null sans coordonnée', () => {
    expect(getEmpriseContour({ type: 'Polygon', coordinates: [] })).toBeNull();
  });
});

describe('intersecteEmprise', () => {
  it('vrai si les emprises se chevauchent ou se touchent', () => {
    expect(intersecteEmprise(carre(0, 0), carre(0.5, 0.5))).toBe(true);
    expect(intersecteEmprise(carre(0, 0), carre(1, 0))).toBe(true);
  });

  it('faux si elles sont séparées', () => {
    expect(intersecteEmprise(carre(0, 0), carre(2, 0))).toBe(false);
    expect(intersecteEmprise(carre(0, 0), carre(0, 3))).toBe(false);
  });
});

describe('listLignesVisibles', () => {
  const a = ligne('a', carre(0, 0));
  const b = ligne('b', carre(10, 10));
  const c = ligne('c', carre(0.5, 0.5));
  const sansContour = ligne('d', null);

  it('garde les lignes dont le contour touche la zone visible, dans l’ordre', () => {
    expect(
      listLignesVisibles([a, b, c, sansContour], carre(0, 0, 2), null).map(
        (l) => l.code
      )
    ).toEqual(['a', 'c']);
  });

  it('garde la sélection à sa place, même hors de la zone visible', () => {
    expect(
      listLignesVisibles([a, b, c], carre(0, 0, 2), 'b').map((l) => l.code)
    ).toEqual(['a', 'b', 'c']);
  });

  it('sans zone visible connue, garde toutes les lignes avec contour', () => {
    expect(
      listLignesVisibles([a, sansContour, c], null, 'c').map((l) => l.code)
    ).toEqual(['a', 'c']);
  });

  it('ignore une sélection absente des lignes', () => {
    expect(
      listLignesVisibles([a], carre(0, 0), 'inconnue').map((l) => l.code)
    ).toEqual(['a']);
  });
});

describe('getEmpriseTerritoire', () => {
  const lignes = [
    ligne('brest', carre(-4.6, 48.3), 'Bretagne'),
    ligne('ajaccio', carre(8.7, 41.9), 'Corse'),
    ligne('cinor', carre(-0.5, 42.3), 'La Réunion'),
    ligne('cirest', carre(-0.4, 42.1), 'La Réunion'),
    ligne('sans-contour', null, 'Mayotte'),
  ];

  it('unit les contours d’un territoire d’outre-mer', () => {
    expect(getEmpriseTerritoire(lignes, 'La Réunion')).toEqual({
      ouest: -0.5,
      sud: 42.1,
      est: 0.6,
      nord: 43.3,
    });
  });

  it('l’Hexagone exclut l’outre-mer et garde la Corse', () => {
    expect(getEmpriseTerritoire(lignes, TERRITOIRE_HEXAGONE)).toEqual({
      ouest: -4.6,
      sud: 41.9,
      est: 9.7,
      nord: 49.3,
    });
  });

  it('renvoie null pour un territoire sans contour', () => {
    expect(getEmpriseTerritoire(lignes, 'Mayotte')).toBeNull();
  });
});

describe('toLignesCarte', () => {
  const carreContour = (ouest: number) => ({
    type: 'Polygon' as const,
    coordinates: [
      [
        [ouest, 0],
        [ouest + 1, 0],
        [ouest + 1, 1],
        [ouest, 1],
        [ouest, 0],
      ] as [number, number][],
    ],
  });

  it('rattache le contour par code et en déduit l’emprise, null sans contour', () => {
    const [avecContour, sansContour] = toLignesCarte(
      [ligne('a', null), ligne('b', null)],
      { a: carreContour(1), autre: carreContour(5) }
    );

    expect(avecContour.contour).toEqual(carreContour(1));
    expect(avecContour.emprise).toEqual({ ouest: 1, sud: 0, est: 2, nord: 1 });
    expect(sansContour.contour).toBeNull();
    expect(sansContour.emprise).toBeNull();
  });

  it('sans fichier de contours, aucune ligne n’a de contour ni d’emprise', () => {
    const [a] = toLignesCarte([ligne('a', null)], {});

    expect(a.contour).toBeNull();
    expect(a.emprise).toBeNull();
  });
});

describe('toLignesCarte pour un Supra', () => {
  const carreContour = (ouest: number) => ({
    type: 'Polygon' as const,
    coordinates: [
      [
        [ouest, 0],
        [ouest + 1, 0],
        [ouest + 1, 1],
        [ouest, 1],
        [ouest, 0],
      ] as [number, number][],
    ],
  });

  it('dessine l’union des EPCI couvertes et en déduit l’emprise', () => {
    const lignes = toLignesCarte(
      [
        ligne('cc1', null),
        {
          ...ligne('petr', null),
          nature: 'PETR',
          epciCouvertes: [
            { code: 'cc1', nom: 'CC 1' },
            { code: 'cc2', nom: 'CC 2' },
            { code: 'absente', nom: 'Absente' },
          ],
        },
      ],
      { cc1: carreContour(0), cc2: carreContour(1) }
    );
    const petr = lignes[1];

    expect(petr.contour).toBeNull();
    expect(petr.contourSupra?.type).toBe('MultiLineString');
    expect(petr.contourSupra?.coordinates.flat()).toHaveLength(7);
    expect(petr.emprise).toEqual({ ouest: 0, sud: 0, est: 2, nord: 1 });
    expect(lignes[0].contourSupra).toBeNull();
  });

  it('un Supra sans EPCI couverte déclarée n’a ni contour ni emprise', () => {
    const [petr] = toLignesCarte(
      [{ ...ligne('petr', null), nature: 'PETR', epciCouvertes: [] }],
      { petr: carreContour(0) }
    );

    expect(petr.contour).toBeNull();
    expect(petr.contourSupra).toBeNull();
    expect(petr.emprise).toBeNull();
  });
});
