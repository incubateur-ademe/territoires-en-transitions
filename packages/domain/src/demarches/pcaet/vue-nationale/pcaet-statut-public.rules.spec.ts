import { describe, expect, it } from 'vitest';
import { CollectivitePcaetObligationEnum } from '../collectivite-pcaet-obligation.enum.schema';
import { DemarchePcaetObligationEnum } from '../demarche-pcaet-obligation.enum.schema';
import { DemarchePcaetStatusEnum } from '../demarche-pcaet-status.enum.schema';
import {
  formatMoisAnnee,
  getObligationPublique,
  getEtapeDemarcheEnCours,
  getPhrasePcaet,
  getStatutPublicPcaet,
  PcaetStatutPublicEnum,
} from './pcaet-statut-public.rules';

describe('getStatutPublicPcaet', () => {
  it('Adopté quand un PCAET est applicable, même avec une démarche en cours', () => {
    expect(
      getStatutPublicPcaet({
        applicable: {
          id: 1,
          status: DemarchePcaetStatusEnum.PUBLIE,
          adoptedAt: '2025-12-03',
          publishedAt: null,
          porteur: { id: 1, nom: 'Brest Métropole' },
          couvrant: false,
        },
        statutsPropres: [
          DemarchePcaetStatusEnum.PUBLIE,
          DemarchePcaetStatusEnum.EN_ELABORATION,
        ],
      })
    ).toBe(PcaetStatutPublicEnum.ADOPTE);
  });

  it('Démarche en cours avant Archivé', () => {
    expect(
      getStatutPublicPcaet({
        applicable: null,
        statutsPropres: [
          DemarchePcaetStatusEnum.ARCHIVE,
          DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
        ],
      })
    ).toBe(PcaetStatutPublicEnum.DEMARCHE_EN_COURS);
  });

  it('Archivé quand seul un PCAET archivé existe', () => {
    expect(
      getStatutPublicPcaet({
        applicable: null,
        statutsPropres: [DemarchePcaetStatusEnum.ARCHIVE],
      })
    ).toBe(PcaetStatutPublicEnum.ARCHIVE);
  });

  it('Aucun PCAET adopté sinon', () => {
    expect(getStatutPublicPcaet({ applicable: null, statutsPropres: [] })).toBe(
      PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE
    );
  });
});

describe('getEtapeDemarcheEnCours', () => {
  it('donne l’étape de la démarche en cours', () => {
    expect(
      getEtapeDemarcheEnCours([
        DemarchePcaetStatusEnum.ARCHIVE,
        DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME,
      ])
    ).toBe(DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME);
  });

  it('null sans démarche en cours', () => {
    expect(
      getEtapeDemarcheEnCours([
        DemarchePcaetStatusEnum.PUBLIE,
        DemarchePcaetStatusEnum.ARCHIVE,
      ])
    ).toBeNull();
  });
});

describe('getObligationPublique', () => {
  it('l’obligation de la démarche prime sur le calcul', () => {
    expect(
      getObligationPublique({
        obligationDemarche: DemarchePcaetObligationEnum.VOLONTAIRE,
        natureInsee: 'CC',
        population: 50_000,
      })
    ).toBe(CollectivitePcaetObligationEnum.VOLONTAIRE);
  });

  it('sans démarche, le calcul d’assujettissement', () => {
    expect(
      getObligationPublique({
        obligationDemarche: null,
        natureInsee: 'CA',
        population: 50_000,
      })
    ).toBe(CollectivitePcaetObligationEnum.OBLIGATOIRE);
    expect(
      getObligationPublique({
        obligationDemarche: null,
        natureInsee: 'CC',
        population: 8_000,
      })
    ).toBe(CollectivitePcaetObligationEnum.NON_OBLIGE);
  });

  it('rien sans démarche quand la population est inconnue', () => {
    expect(
      getObligationPublique({
        obligationDemarche: null,
        natureInsee: 'CC',
        population: null,
      })
    ).toBeNull();
  });

  it('rien pour un Supra, même avec une démarche', () => {
    expect(
      getObligationPublique({
        obligationDemarche: DemarchePcaetObligationEnum.OBLIGATOIRE,
        natureInsee: 'PETR',
        population: 120_000,
      })
    ).toBeNull();
  });
});

describe('formatMoisAnnee', () => {
  it.each([
    ['2025-12-03', 'déc. 2025'],
    ['2024-01-31', 'janv. 2024'],
    ['2019-08-15', 'août 2019'],
  ])('%s donne %s', (date, attendu) => {
    expect(formatMoisAnnee(date)).toBe(attendu);
  });
});

describe('getPhrasePcaet', () => {
  it('PCAET propre adopté', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.ADOPTE,
        etapeDemarche: null,
        obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
        dateAdoption: '2025-12-03',
        porteur: null,
      })
    ).toBe('Adopté en déc. 2025, en cours de mise en œuvre.');
  });

  it('PCAET propre adopté sans date connue', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.ADOPTE,
        etapeDemarche: null,
        obligation: null,
        dateAdoption: null,
        porteur: null,
      })
    ).toBe('Adopté, en cours de mise en œuvre.');
  });

  it('PCAET porté par un Supra', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.ADOPTE,
        etapeDemarche: null,
        obligation: CollectivitePcaetObligationEnum.NON_OBLIGE,
        dateAdoption: '2024-05-15',
        porteur: { nom: 'PETR du Pays de Brocéliande' },
      })
    ).toBe('Porté par PETR du Pays de Brocéliande, adopté en 2024.');
  });

  it('obligée sans PCAET', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
        etapeDemarche: null,
        obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
        dateAdoption: null,
        porteur: null,
      })
    ).toBe('Collectivité obligée, aucun PCAET adopté sur la plateforme.');
  });

  it('non obligée sans PCAET', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
        etapeDemarche: null,
        obligation: CollectivitePcaetObligationEnum.NON_OBLIGE,
        dateAdoption: null,
        porteur: null,
      })
    ).toBe('Collectivité non soumise à l’obligation de PCAET.');
  });

  it('démarche en cours : phrase de l’étape', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
        etapeDemarche: DemarchePcaetStatusEnum.INSTRUIT,
        obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
        dateAdoption: null,
        porteur: null,
      })
    ).toBe('Instruction terminée, pas encore adopté.');
  });

  it('archivé : date du dernier PCAET adopté', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.ARCHIVE,
        etapeDemarche: null,
        obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
        dateAdoption: '2020-12-10',
        porteur: null,
      })
    ).toBe('Dernier PCAET adopté en déc. 2020, archivé.');
  });

  it('obligation inconnue sans PCAET : rien n’est affirmé', () => {
    expect(
      getPhrasePcaet({
        statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
        etapeDemarche: null,
        obligation: null,
        dateAdoption: null,
        porteur: null,
      })
    ).toBe('Aucun PCAET adopté sur la plateforme.');
  });
});
