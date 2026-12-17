import { describe, expect, it } from 'vitest';
import { PcaetStatutPublicEnum } from './pcaet-statut-public.rules';
import {
  correspondFiltresLabels,
  getLabelsEnVigueur,
  getLibelleEtoiles,
  getNiveauLabel,
  getPhraseLabels,
  type VueNationaleLabel,
} from './vue-nationale-labels.rules';
import {
  filterAndSortVueNationale,
  getTriVueNationale,
  type VueNationaleFiltres,
  type VueNationalePcaetLigne,
} from './vue-nationale-pcaet.rules';

const cae4: VueNationaleLabel = { referentiel: 'cae', etoiles: 4 };
const eci2: VueNationaleLabel = { referentiel: 'eci', etoiles: 2 };
const eci5: VueNationaleLabel = { referentiel: 'eci', etoiles: 5 };

describe('getLabelsEnVigueur', () => {
  it('garde la dernière labellisation obtenue par référentiel, dans l’ordre CAE puis ECI', () => {
    expect(
      getLabelsEnVigueur([
        { referentiel: 'eci', etoiles: 1, obtenueLe: '2021-03-01' },
        { referentiel: 'cae', etoiles: 2, obtenueLe: '2019-06-01' },
        { referentiel: 'cae', etoiles: 4, obtenueLe: '2023-06-01' },
        { referentiel: 'eci', etoiles: 2, obtenueLe: '2024-01-15' },
      ])
    ).toEqual([cae4, eci2]);
  });

  it('une dernière labellisation à 0 étoile retire le label du référentiel', () => {
    expect(
      getLabelsEnVigueur([
        { referentiel: 'cae', etoiles: 3, obtenueLe: '2018-01-01' },
        { referentiel: 'cae', etoiles: 0, obtenueLe: '2022-01-01' },
      ])
    ).toEqual([]);
  });

  it('ignore les référentiels sans label T.E.T.E', () => {
    expect(
      getLabelsEnVigueur([
        { referentiel: 'te', etoiles: 3, obtenueLe: '2024-01-01' },
        { referentiel: 'te-test', etoiles: 5, obtenueLe: '2024-01-01' },
      ])
    ).toEqual([]);
  });

  it('aucune labellisation : aucun label', () => {
    expect(getLabelsEnVigueur([])).toEqual([]);
  });
});

describe('getNiveauLabel', () => {
  it('sans référentiel, le meilleur label', () => {
    expect(getNiveauLabel([cae4, eci5])).toBe(5);
  });

  it('avec un référentiel, le label de ce référentiel ou 0', () => {
    expect(getNiveauLabel([cae4, eci2], 'cae')).toBe(4);
    expect(getNiveauLabel([eci2], 'cae')).toBe(0);
  });
});

describe('correspondFiltresLabels', () => {
  it('sans filtre, tout correspond, labellisée ou non', () => {
    expect(correspondFiltresLabels([], {})).toBe(true);
    expect(correspondFiltresLabels([cae4], {})).toBe(true);
  });

  it('un référentiel seul garde les labellisées sur ce référentiel', () => {
    expect(correspondFiltresLabels([cae4], { referentiel: 'cae' })).toBe(true);
    expect(correspondFiltresLabels([eci2], { referentiel: 'cae' })).toBe(false);
    expect(correspondFiltresLabels([], { referentiel: 'cae' })).toBe(false);
  });

  it('un niveau garde ce nombre d’étoiles et plus, sur le meilleur label', () => {
    expect(correspondFiltresLabels([cae4, eci2], { niveau: '4' })).toBe(true);
    expect(correspondFiltresLabels([eci2], { niveau: '3' })).toBe(false);
  });

  it('un niveau et un référentiel regardent ce référentiel seulement', () => {
    expect(
      correspondFiltresLabels([cae4, eci2], { referentiel: 'eci', niveau: '3' })
    ).toBe(false);
    expect(
      correspondFiltresLabels([cae4, eci5], { referentiel: 'eci', niveau: '5' })
    ).toBe(true);
  });

  it('« Sans label » garde les collectivités sans label, ou sans label sur le référentiel choisi', () => {
    expect(correspondFiltresLabels([], { niveau: 'sans' })).toBe(true);
    expect(correspondFiltresLabels([eci2], { niveau: 'sans' })).toBe(false);
    expect(
      correspondFiltresLabels([eci2], { referentiel: 'cae', niveau: 'sans' })
    ).toBe(true);
  });
});

describe('libellés', () => {
  it('une phrase par label, ou « Pas encore labellisée. »', () => {
    expect(getPhraseLabels([cae4, eci2])).toBe(
      'Climat Air Énergie 4/5 · Économie Circulaire 2/5'
    );
    expect(getPhraseLabels([])).toBe('Pas encore labellisée.');
  });

  it('le libellé accessible des étoiles', () => {
    expect(getLibelleEtoiles(cae4)).toBe(
      'Climat Air Énergie : 4 étoiles sur 5'
    );
    expect(getLibelleEtoiles({ referentiel: 'eci', etoiles: 1 })).toBe(
      'Économie Circulaire : 1 étoile sur 5'
    );
  });
});

const ligne = (
  nom: string,
  labels: VueNationaleLabel[],
  population: number
): VueNationalePcaetLigne => ({
  code: nom,
  nom,
  nature: 'CA',
  region: 'Bretagne',
  departement: 'Finistère',
  population,
  statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
  etapeDemarche: null,
  obligation: null,
  dateAdoption: null,
  dateTransmission: null,
  porteur: null,
  epciCouvertes: null,
  pcaetId: null,
  precedent: null,
  labels,
});

const sansFiltre: VueNationaleFiltres = {
  recherche: '',
  statut: null,
  obligation: null,
  nature: null,
  region: null,
  departement: null,
};

const brest = ligne('Brest', [cae4], 210_000);
const quimper = ligne('Quimper', [cae4, eci5], 100_000);
const morlaix = ligne('Morlaix', [eci2], 65_000);
const pleyben = ligne('Pleyben', [], 15_000);
const lignes = [pleyben, morlaix, brest, quimper];

const noms = (resultat: VueNationalePcaetLigne[]) =>
  resultat.map(({ nom }) => nom);

describe('filterAndSortVueNationale en mode Labels', () => {
  it('trie par meilleur label, puis population', () => {
    expect(
      noms(filterAndSortVueNationale(lignes, sansFiltre, 'niveau'))
    ).toEqual(['Quimper', 'Brest', 'Morlaix', 'Pleyben']);
  });

  it('trie par label du référentiel choisi', () => {
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          { ...sansFiltre, referentiel: 'eci' },
          'niveau'
        )
      )
    ).toEqual(['Quimper', 'Morlaix']);
  });

  it('filtre par niveau', () => {
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          { ...sansFiltre, niveau: '4' },
          'niveau'
        )
      )
    ).toEqual(['Quimper', 'Brest']);
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          { ...sansFiltre, niveau: 'sans' },
          'niveau'
        )
      )
    ).toEqual(['Pleyben']);
  });
});

describe('getTriVueNationale', () => {
  it('sans tri choisi, le tri par défaut du mode', () => {
    expect(getTriVueNationale('pcaet', null)).toBe('recent');
    expect(getTriVueNationale('labels', null)).toBe('niveau');
  });

  it('un tri d’un autre mode revient au tri par défaut', () => {
    expect(getTriVueNationale('labels', 'recent')).toBe('niveau');
    expect(getTriVueNationale('pcaet', 'niveau')).toBe('recent');
  });

  it('un tri commun aux deux modes est gardé', () => {
    expect(getTriVueNationale('labels', 'population')).toBe('population');
  });
});
