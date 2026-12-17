import { describe, expect, it } from 'vitest';
import { PcaetStatutPublicEnum } from './pcaet-statut-public.rules';
import {
  filterAndSortVueNationale,
  listDepartementsVueNationale,
  listRegionsVueNationale,
  type VueNationaleFiltres,
  type VueNationalePcaetLigne,
} from './vue-nationale-pcaet.rules';

const ligne = (
  ligneArgs: Partial<VueNationalePcaetLigne> & { nom: string }
): VueNationalePcaetLigne => ({
  code: ligneArgs.nom,
  nature: 'CC',
  region: 'Bretagne',
  departement: 'Finistère',
  population: 10_000,
  statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
  etapeDemarche: null,
  obligation: 'non_oblige',
  dateAdoption: null,
  dateTransmission: null,
  porteur: null,
  epciCouvertes: null,
  pcaetId: null,
  precedent: null,
  labels: [],
  ...ligneArgs,
});

const sansFiltre: VueNationaleFiltres = {
  recherche: '',
  statut: null,
  obligation: null,
  nature: null,
  region: null,
  departement: null,
};

const brest = ligne({
  nom: 'Brest Métropole',
  nature: 'METRO',
  population: 210_000,
  statut: PcaetStatutPublicEnum.ADOPTE,
  obligation: 'obligatoire',
  dateAdoption: '2025-12-03',
  pcaetId: 1,
});
const quimper = ligne({
  nom: 'Quimper Bretagne Occidentale',
  nature: 'CA',
  population: 100_000,
  statut: PcaetStatutPublicEnum.ADOPTE,
  obligation: 'obligatoire',
  dateAdoption: '2021-02-01',
  pcaetId: 2,
});
const morlaix = ligne({
  nom: 'Morlaix Communauté',
  nature: 'CA',
  population: 65_000,
  obligation: 'obligatoire',
});
const pleyben = ligne({ nom: 'CC Pleyben-Châteaulin-Porzay' });
const angers = ligne({
  nom: 'Angers Loire Métropole',
  nature: 'METRO',
  region: 'Pays de la Loire',
  departement: 'Maine-et-Loire',
  population: 300_000,
  obligation: 'obligatoire',
});
const lignes = [pleyben, angers, morlaix, quimper, brest];

const noms = (resultat: VueNationalePcaetLigne[]) =>
  resultat.map(({ nom }) => nom);

describe('filterAndSortVueNationale', () => {
  it('trie par défaut les adoptés les plus récents, puis les obligées, puis les non obligées', () => {
    expect(
      noms(filterAndSortVueNationale(lignes, sansFiltre, 'recent'))
    ).toEqual([
      'Brest Métropole',
      'Quimper Bretagne Occidentale',
      'Angers Loire Métropole',
      'Morlaix Communauté',
      'CC Pleyben-Châteaulin-Porzay',
    ]);
  });

  it('place les démarches en cours puis les archivés entre les adoptés et les obligées', () => {
    const enCours = ligne({
      nom: 'CC du Pays de Landivisiau',
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: 'en_elaboration',
      obligation: 'obligatoire',
    });
    const archive = ligne({
      nom: 'CC du Pays des Abers',
      statut: PcaetStatutPublicEnum.ARCHIVE,
      obligation: 'obligatoire',
      dateAdoption: '2019-06-01',
    });
    expect(
      noms(
        filterAndSortVueNationale(
          [pleyben, archive, morlaix, enCours, brest],
          sansFiltre,
          'recent'
        )
      )
    ).toEqual([
      'Brest Métropole',
      'CC du Pays de Landivisiau',
      'CC du Pays des Abers',
      'Morlaix Communauté',
      'CC Pleyben-Châteaulin-Porzay',
    ]);
  });

  it('trie par population décroissante', () => {
    expect(
      noms(filterAndSortVueNationale(lignes, sansFiltre, 'population'))
    ).toEqual([
      'Angers Loire Métropole',
      'Brest Métropole',
      'Quimper Bretagne Occidentale',
      'Morlaix Communauté',
      'CC Pleyben-Châteaulin-Porzay',
    ]);
  });

  it('trie par nom', () => {
    expect(noms(filterAndSortVueNationale(lignes, sansFiltre, 'nom'))).toEqual([
      'Angers Loire Métropole',
      'Brest Métropole',
      'CC Pleyben-Châteaulin-Porzay',
      'Morlaix Communauté',
      'Quimper Bretagne Occidentale',
    ]);
  });

  it('cherche par nom sans tenir compte de la casse ni des accents', () => {
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          { ...sansFiltre, recherche: '  chateaulin ' },
          'nom'
        )
      )
    ).toEqual(['CC Pleyben-Châteaulin-Porzay']);
  });

  it('filtre par statut', () => {
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          { ...sansFiltre, statut: PcaetStatutPublicEnum.ADOPTE },
          'nom'
        )
      )
    ).toEqual(['Brest Métropole', 'Quimper Bretagne Occidentale']);
  });

  it('filtre par obligation, type, région et département', () => {
    expect(
      noms(
        filterAndSortVueNationale(
          lignes,
          {
            ...sansFiltre,
            obligation: 'obligatoire',
            nature: 'CA',
            region: 'Bretagne',
            departement: 'Finistère',
          },
          'nom'
        )
      )
    ).toEqual(['Morlaix Communauté', 'Quimper Bretagne Occidentale']);
  });

  it('ne modifie pas la liste reçue', () => {
    const copie = [...lignes];
    filterAndSortVueNationale(lignes, sansFiltre, 'nom');
    expect(lignes).toEqual(copie);
  });
});

describe('listes des filtres', () => {
  it('les régions, sans doublon et dans l’ordre alphabétique', () => {
    expect(listRegionsVueNationale(lignes)).toEqual([
      'Bretagne',
      'Pays de la Loire',
    ]);
  });

  it('les départements de la région choisie', () => {
    expect(listDepartementsVueNationale(lignes, 'Pays de la Loire')).toEqual([
      'Maine-et-Loire',
    ]);
    expect(listDepartementsVueNationale(lignes, null)).toEqual([
      'Finistère',
      'Maine-et-Loire',
    ]);
  });
});
