import { describe, expect, it } from 'vitest';
import { StatutEnum } from '../../../plans/fiches/statut.enum.schema';
import { CollectivitePcaetObligationEnum } from '../collectivite-pcaet-obligation.enum.schema';
import { PcaetStatutPublicEnum } from '../vue-nationale/pcaet-statut-public.rules';
import {
  formatDateLongue,
  getActionsEngagees,
  getCarteResumePcaet,
  getFaitsResumePcaet,
  getLibelleActions,
  getLibelleTerritoireCouvert,
  getPeriodePcaet,
  getPhraseResumePcaet,
  getTitreResumePcaet,
  ResumePcaetCouvertureEnum,
  type ResumePcaetApplicable,
  type ResumePcaetCollectivite,
} from './resume-pcaet.rules';

const pcaetPropre: ResumePcaetApplicable = {
  id: 1,
  titre: 'PCAET 2022-2028',
  couverture: ResumePcaetCouvertureEnum.PROPRE,
  adopteLe: '2022-03-24',
  periode: { debut: 2022, fin: 2028 },
  porteur: { code: '243500139', nom: 'Rennes Métropole' },
  pilotes: [{ nom: 'Élise Martin' }],
  territoireCouvert: { nbCommunes: 43, nbEpciCouvertes: 0 },
  nbActions: 86,
  partActionsEngagees: 41,
};

const adopte = (pcaet: ResumePcaetApplicable): ResumePcaetCollectivite => ({
  statut: PcaetStatutPublicEnum.ADOPTE,
  etapeDemarche: null,
  dateTransmission: null,
  dateAdoption: pcaet.adopteLe,
  obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
  pcaet,
  precedent: null,
});

const pcaetSupra: ResumePcaetApplicable = {
  ...pcaetPropre,
  couverture: ResumePcaetCouvertureEnum.COUVRANTE,
  adopteLe: '2021-11-18',
  periode: { debut: 2021, fin: 2027 },
  porteur: { code: '200000001', nom: 'PETR du Pays Midi-Quercy' },
  territoireCouvert: { nbCommunes: 0, nbEpciCouvertes: 3 },
  nbActions: 54,
};

describe('getPeriodePcaet', () => {
  it('court six ans à partir de l’année d’adoption', () => {
    expect(getPeriodePcaet('2022-03-24')).toEqual({ debut: 2022, fin: 2028 });
  });

  it('rien sans date d’adoption', () => {
    expect(getPeriodePcaet(null)).toBeNull();
  });
});

describe('getActionsEngagees', () => {
  it('compte en cours, en retard et réalisé comme engagées', () => {
    expect(
      getActionsEngagees([
        StatutEnum.EN_COURS,
        StatutEnum.EN_RETARD,
        StatutEnum.REALISE,
        StatutEnum.A_VENIR,
        StatutEnum.ABANDONNE,
        StatutEnum.EN_PAUSE,
        null,
        StatutEnum.A_DISCUTER,
      ])
    ).toEqual({ nbActions: 8, partActionsEngagees: 38 });
  });

  it('pas de part sans action', () => {
    expect(getActionsEngagees([])).toEqual({
      nbActions: 0,
      partActionsEngagees: null,
    });
  });
});

describe('libellés', () => {
  it('formate une date civile en toutes lettres', () => {
    expect(formatDateLongue('2022-03-04')).toBe('4 mars 2022');
  });

  it('territoire couvert : EPCI couvertes d’abord, sinon communes', () => {
    expect(
      getLibelleTerritoireCouvert({ nbCommunes: 12, nbEpciCouvertes: 3 })
    ).toBe('3 EPCI couvertes');
    expect(
      getLibelleTerritoireCouvert({ nbCommunes: 43, nbEpciCouvertes: 0 })
    ).toBe('43 communes');
    expect(
      getLibelleTerritoireCouvert({ nbCommunes: 0, nbEpciCouvertes: 0 })
    ).toBeNull();
  });

  it('actions : nombre et part engagée', () => {
    expect(getLibelleActions(pcaetPropre)).toBe('86 actions, 41 % engagées');
    expect(getLibelleActions({ nbActions: 1, partActionsEngagees: 0 })).toBe(
      '1 action, 0 % engagée'
    );
    expect(
      getLibelleActions({ nbActions: 0, partActionsEngagees: null })
    ).toBeNull();
  });
});

describe('PCAET adopté propre', () => {
  const resume = adopte(pcaetPropre);

  it('titre, phrase et faits du proto', () => {
    expect(getTitreResumePcaet(resume)).toBe('PCAET 2022-2028');
    expect(getPhraseResumePcaet(resume)).toBe(
      'Adopté en mars 2022, en cours de mise en œuvre.'
    );
    expect(getFaitsResumePcaet(resume)).toEqual([
      { libelle: 'Date d’adoption', valeur: '24 mars 2022' },
      { libelle: 'Période', valeur: '2022-2028' },
      { libelle: 'Porteur', valeur: 'Rennes Métropole' },
      { libelle: 'Pilote', valeur: 'Élise Martin' },
      { libelle: 'Territoire couvert', valeur: '43 communes' },
      { libelle: 'Actions', valeur: '86 actions, 41 % engagées' },
    ]);
  });

  it('carte de la colonne droite', () => {
    expect(getCarteResumePcaet(resume)).toEqual({
      principal: 'Adopté le 24 mars 2022',
      secondaire: 'Période 2022-2028 · 86 actions',
    });
  });
});

describe('PCAET d’un porteur qui couvre la collectivité', () => {
  const resume = adopte(pcaetSupra);

  it('« Couverte par » avec le porteur en premier', () => {
    expect(getTitreResumePcaet(resume)).toBe(
      'Couverte par le PCAET porté par PETR du Pays Midi-Quercy'
    );
    expect(getPhraseResumePcaet(resume)).toBe(
      'Porté par PETR du Pays Midi-Quercy, adopté en 2021.'
    );
    expect(getFaitsResumePcaet(resume)[0]).toEqual({
      libelle: 'Porteur',
      valeur: 'PETR du Pays Midi-Quercy',
    });
    expect(getFaitsResumePcaet(resume)).toContainEqual({
      libelle: 'Territoire couvert',
      valeur: '3 EPCI couvertes',
    });
  });

  it('carte de la colonne droite', () => {
    expect(getCarteResumePcaet(resume).principal).toBe(
      'Porté par PETR du Pays Midi-Quercy'
    );
  });
});

describe('aucun PCAET adopté', () => {
  const aucun = (
    obligation: ResumePcaetCollectivite['obligation']
  ): ResumePcaetCollectivite => ({
    statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
    etapeDemarche: null,
    dateTransmission: null,
    dateAdoption: null,
    obligation,
    pcaet: null,
    precedent: null,
  });

  it('collectivité obligée', () => {
    const resume = aucun(CollectivitePcaetObligationEnum.OBLIGATOIRE);
    expect(getTitreResumePcaet(resume)).toBe('Aucun PCAET adopté');
    expect(getPhraseResumePcaet(resume)).toBe(
      'Collectivité obligée, aucun PCAET adopté sur la plateforme.'
    );
    expect(getFaitsResumePcaet(resume)).toEqual([]);
    expect(getCarteResumePcaet(resume)).toEqual({
      principal: 'Collectivité obligée',
      secondaire: 'Aucun PCAET adopté pour le moment',
    });
  });

  it('collectivité non obligée', () => {
    const resume = aucun(CollectivitePcaetObligationEnum.NON_OBLIGE);
    expect(getPhraseResumePcaet(resume)).toBe(
      'Collectivité non soumise à l’obligation de PCAET.'
    );
    expect(getCarteResumePcaet(resume).principal).toBe(
      'Collectivité non obligée'
    );
  });

  it('obligation inconnue (commune, Supra)', () => {
    const resume = aucun(null);
    expect(getPhraseResumePcaet(resume)).toBe(
      'Aucun PCAET adopté sur la plateforme.'
    );
    expect(getCarteResumePcaet(resume)).toEqual({
      principal: 'Aucun PCAET adopté',
      secondaire: null,
    });
  });
});
