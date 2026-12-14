import { describe, expect, it } from 'vitest';
import {
  formatEvolutionObjectifLongTerme,
  getEvolutionObjectifLongTerme,
  listPagePcaetGraphiques,
} from './page-pcaet-graphiques.rules';
import type {
  PagePcaetDiagnostic,
  PagePcaetIndicateur,
  PagePcaetIndicateurValeur,
} from './page-pcaet.types';

const indicateur = (
  id: number,
  identifiantReferentiel: string
): PagePcaetIndicateur => ({
  id,
  identifiantReferentiel,
  titre: `Titre ${identifiantReferentiel}`,
  unite: 'kteq CO2',
  precision: 1,
  periodicite: 'annuelle',
  isApplicable: true,
});

let prochainId = 1;
const valeur = (
  indicateurId: number,
  annee: number,
  resultat: number | null,
  objectif: number | null
): PagePcaetIndicateurValeur => ({
  id: prochainId++,
  indicateurId,
  dateValeur: `${annee}-01-01`,
  periodicite: 'annuelle',
  resultat,
  objectif,
});

const diagnostic = (
  indicateurs: PagePcaetIndicateur[],
  valeurs: PagePcaetIndicateurValeur[]
): PagePcaetDiagnostic => ({
  indicateurs,
  valeurs,
  vulnerabilite: { thematiques: [], lignes: [] },
});

describe('listPagePcaetGraphiques', () => {
  it('suit l’ordre de la maquette et garde titre, unité et précision', () => {
    const graphiques = listPagePcaetGraphiques(
      diagnostic(
        [indicateur(2, 'cae_4.a'), indicateur(1, 'cae_1.a')],
        [valeur(1, 2019, 300, null), valeur(2, 2018, 40, null)]
      )
    );
    expect(graphiques.map((g) => g.identifiantReferentiel)).toEqual([
      'cae_1.a',
      'cae_4.a',
    ]);
    expect(graphiques[0]).toMatchObject({
      titre: 'Émissions de gaz à effet de serre',
      unite: 'kteq CO2',
      precision: 1,
    });
  });

  it('écarte un indicateur sans valeur et un indicateur hors liste', () => {
    const graphiques = listPagePcaetGraphiques(
      diagnostic(
        [
          indicateur(1, 'cae_63.a'),
          indicateur(2, 'cae_1.c'),
          indicateur(3, 'cae_2.a'),
        ],
        [
          valeur(1, 2030, null, null),
          valeur(2, 2019, 10, null),
          valeur(3, 2019, 9716, null),
        ]
      )
    );
    expect(graphiques.map((g) => g.identifiantReferentiel)).toEqual([
      'cae_2.a',
    ]);
  });

  it('réunit résultat et objectif d’une même année, triés par année', () => {
    const [graphique] = listPagePcaetGraphiques(
      diagnostic(
        [indicateur(1, 'cae_1.a')],
        [
          valeur(1, 2050, null, 155),
          valeur(1, 2019, 1985, null),
          valeur(1, 2030, null, 1151),
          valeur(1, 2030, 1500, null),
        ]
      )
    );
    expect(graphique.points).toEqual([
      { annee: 2019, resultat: 1985, objectif: null },
      { annee: 2030, resultat: 1500, objectif: 1151 },
      { annee: 2050, resultat: null, objectif: 155 },
    ]);
  });
});

describe('getEvolutionObjectifLongTerme', () => {
  it('compare l’objectif 2050 au dernier résultat', () => {
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2015, resultat: 400, objectif: null },
        { annee: 2019, resultat: 1000, objectif: null },
        { annee: 2050, resultat: null, objectif: 170 },
      ])
    ).toEqual({ pourcentage: -83, anneeReference: 2019 });
  });

  it('donne une hausse pour un objectif supérieur', () => {
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2022, resultat: 733, objectif: null },
        { annee: 2050, resultat: null, objectif: 2932 },
      ])
    ).toEqual({ pourcentage: 300, anneeReference: 2022 });
  });

  it('renvoie null sans objectif 2050, sans résultat ou avec un résultat nul', () => {
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2019, resultat: 10, objectif: null },
        { annee: 2030, resultat: null, objectif: 5 },
      ])
    ).toBeNull();
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2050, resultat: null, objectif: 5 },
      ])
    ).toBeNull();
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2019, resultat: 0, objectif: null },
        { annee: 2050, resultat: null, objectif: 5 },
      ])
    ).toBeNull();
  });

  it('renvoie null pour un objectif 2050 à 0, probablement non saisi', () => {
    expect(
      getEvolutionObjectifLongTerme([
        { annee: 2018, resultat: 4200, objectif: null },
        { annee: 2050, resultat: null, objectif: 0 },
      ])
    ).toBeNull();
  });
});

describe('formatEvolutionObjectifLongTerme', () => {
  it('écrit le signe moins typographique, le plus et zéro', () => {
    expect(
      formatEvolutionObjectifLongTerme({
        pourcentage: -83,
        anneeReference: 2019,
      })
    ).toBe('Objectif 2050 : −83 % par rapport à 2019');
    expect(
      formatEvolutionObjectifLongTerme({
        pourcentage: 300,
        anneeReference: 2022,
      })
    ).toBe('Objectif 2050 : +300 % par rapport à 2022');
    expect(
      formatEvolutionObjectifLongTerme({ pourcentage: 0, anneeReference: 2022 })
    ).toBe('Objectif 2050 : 0 % par rapport à 2022');
  });
});
