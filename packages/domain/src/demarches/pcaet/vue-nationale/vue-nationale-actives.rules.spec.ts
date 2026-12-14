import { describe, expect, it } from 'vitest';
import {
  filterAndSortActives,
  getTypeCollectiviteActive,
  listTypesCollectiviteActive,
  type VueNationaleActiveLigne,
  type VueNationaleFiltresActives,
} from './vue-nationale-actives.rules';

const ligne = (
  valeurs: Partial<VueNationaleActiveLigne> & { code: string; nom: string }
): VueNationaleActiveLigne => ({
  type: 'CC',
  region: null,
  departement: null,
  population: null,
  emprise: null,
  ...valeurs,
});

const grandEst = ligne({
  code: '200052264',
  nom: 'Grand Est',
  type: 'region',
  region: 'Grand Est',
  population: 5_500_000,
});
const aisne = ligne({
  code: '220200026',
  nom: 'Aisne',
  type: 'departement',
  region: 'Hauts-de-France',
  departement: 'Aisne',
  population: 530_000,
});
const lyon = ligne({
  code: '200046977',
  nom: 'Métropole de Lyon',
  type: 'METRO',
  region: 'Auvergne-Rhône-Alpes',
  departement: 'Rhône',
  population: 1_420_000,
});
const besancon = ligne({
  code: '25056',
  nom: 'Besançon',
  type: 'commune',
  region: 'Bourgogne-Franche-Comté',
  departement: 'Doubs',
  population: 120_000,
});

const sansFiltre: VueNationaleFiltresActives = {
  recherche: '',
  type: null,
  region: null,
  departement: null,
};

describe('getTypeCollectiviteActive', () => {
  it('garde le type des régions, départements et communes', () => {
    expect(
      getTypeCollectiviteActive({ type: 'region', natureInsee: null })
    ).toBe('region');
    expect(
      getTypeCollectiviteActive({ type: 'departement', natureInsee: null })
    ).toBe('departement');
    expect(
      getTypeCollectiviteActive({ type: 'commune', natureInsee: null })
    ).toBe('commune');
  });

  it('prend la nature des EPCI, ou « autre » sans nature', () => {
    expect(getTypeCollectiviteActive({ type: 'epci', natureInsee: 'CA' })).toBe(
      'CA'
    );
    expect(getTypeCollectiviteActive({ type: 'epci', natureInsee: null })).toBe(
      'autre'
    );
  });
});

describe('listTypesCollectiviteActive', () => {
  it('liste les types présents dans l’ordre du filtre', () => {
    expect(listTypesCollectiviteActive([besancon, lyon, grandEst])).toEqual([
      'region',
      'METRO',
      'commune',
    ]);
  });
});

describe('filterAndSortActives', () => {
  const lignes = [besancon, aisne, lyon, grandEst];

  it('trie par population décroissante par défaut', () => {
    expect(
      filterAndSortActives(lignes, sansFiltre, 'population').map(
        ({ nom }) => nom
      )
    ).toEqual(['Grand Est', 'Métropole de Lyon', 'Aisne', 'Besançon']);
  });

  it('trie par nom', () => {
    expect(
      filterAndSortActives(lignes, sansFiltre, 'nom').map(({ nom }) => nom)
    ).toEqual(['Aisne', 'Besançon', 'Grand Est', 'Métropole de Lyon']);
  });

  it('filtre par type, région, département et recherche sans accents', () => {
    expect(
      filterAndSortActives(lignes, { ...sansFiltre, type: 'region' }, 'nom')
    ).toEqual([grandEst]);
    expect(
      filterAndSortActives(
        lignes,
        { ...sansFiltre, region: 'Hauts-de-France' },
        'nom'
      )
    ).toEqual([aisne]);
    expect(
      filterAndSortActives(
        lignes,
        { ...sansFiltre, departement: 'Doubs' },
        'nom'
      )
    ).toEqual([besancon]);
    expect(
      filterAndSortActives(
        lignes,
        { ...sansFiltre, recherche: 'besanc' },
        'nom'
      )
    ).toEqual([besancon]);
  });
});
