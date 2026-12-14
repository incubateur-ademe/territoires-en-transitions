import { describe, expect, it } from 'vitest';
import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';
import {
  getLibellePcaetRemplacePar,
  getPagePcaetHistorique,
  getPcaetHistorique,
  toPagePcaetLien,
  type PagePcaetHistoriqueCandidat,
} from './page-pcaet-historique.rules';
import { PagePcaetStatutEnum } from './page-pcaet.types';

const brest = { id: 1, nom: 'Brest Métropole', code: '242900314' };
const cc = { id: 3, nom: 'CC de Brocéliande', code: '243500774' };
const petr = { id: 2, nom: 'PETR du Pays de Brocéliande', code: '200070589' };

const pcaet = (
  id: number,
  { id: porteurId, nom, code }: typeof brest,
  adoptedAt: string | null,
  status: DemarchePcaetStatus = DemarchePcaetStatusEnum.ARCHIVE
): PagePcaetHistoriqueCandidat => ({
  id,
  status,
  adoptedAt,
  publishedAt: adoptedAt ? `${adoptedAt}T10:00:00Z` : '2020-01-01T10:00:00Z',
  porteur: { id: porteurId, nom },
  titre: `Plan Climat ${id}`,
  porteurCode: code,
});

const ids = (liste: { id: number }[]) => liste.map(({ id }) => id);

describe('getPcaetHistorique', () => {
  it('sans PCAET : ni applicable ni historique', () => {
    expect(getPcaetHistorique({ propres: [], couvrants: [] })).toEqual({
      applicable: null,
      historique: [],
    });
  });

  it('les PCAET plus anciens que l’applicable, du plus récent au plus ancien', () => {
    const { applicable, historique } = getPcaetHistorique({
      propres: [
        pcaet(10, brest, '2012-05-01'),
        pcaet(12, brest, '2025-12-03', DemarchePcaetStatusEnum.PUBLIE),
        pcaet(11, brest, '2019-06-01'),
      ],
      couvrants: [],
    });

    expect(applicable?.id).toBe(12);
    expect(ids(historique)).toEqual([11, 10]);
  });

  it.each([
    DemarchePcaetStatusEnum.EN_ELABORATION,
    DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
    DemarchePcaetStatusEnum.INSTRUIT,
    DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME,
  ])('un dépôt au statut %s n’entre jamais dans l’historique', (status) => {
    const { historique } = getPcaetHistorique({
      propres: [
        pcaet(12, brest, '2025-12-03', DemarchePcaetStatusEnum.PUBLIE),
        pcaet(11, brest, '2019-06-01', status),
      ],
      couvrants: [],
    });

    expect(historique).toEqual([]);
  });

  it('un renouvellement en cours ne passe pas l’applicable en historique', () => {
    const { applicable, historique } = getPcaetHistorique({
      propres: [
        pcaet(11, brest, '2019-06-01', DemarchePcaetStatusEnum.PUBLIE),
        pcaet(12, brest, null, DemarchePcaetStatusEnum.EN_ELABORATION),
      ],
      couvrants: [],
    });

    expect(applicable?.id).toBe(11);
    expect(historique).toEqual([]);
  });

  it('Supra plus récent : le PCAET propre encore publié passe en historique', () => {
    const { applicable, historique } = getPcaetHistorique({
      propres: [
        pcaet(20, cc, '2018-03-01', DemarchePcaetStatusEnum.PUBLIE),
        pcaet(19, cc, '2012-03-01'),
      ],
      couvrants: [
        pcaet(21, petr, '2024-05-15', DemarchePcaetStatusEnum.PUBLIE),
      ],
    });

    expect(applicable?.id).toBe(21);
    expect(ids(historique)).toEqual([20, 19]);
  });

  it('PCAET propre plus récent que le Supra : il reste applicable', () => {
    const { applicable, historique } = getPcaetHistorique({
      propres: [pcaet(20, cc, '2025-01-10', DemarchePcaetStatusEnum.PUBLIE)],
      couvrants: [
        pcaet(21, petr, '2024-05-15', DemarchePcaetStatusEnum.PUBLIE),
      ],
    });

    expect(applicable?.id).toBe(20);
    expect(historique).toEqual([]);
  });

  it('les PCAET du Supra n’entrent pas dans l’historique du porteur couvert', () => {
    const { historique } = getPcaetHistorique({
      propres: [pcaet(20, cc, '2025-01-10', DemarchePcaetStatusEnum.PUBLIE)],
      couvrants: [pcaet(21, petr, '2016-05-15')],
    });

    expect(historique).toEqual([]);
  });

  it('sans PCAET applicable, tous les PCAET archivés sont en historique', () => {
    const { applicable, historique } = getPcaetHistorique({
      propres: [pcaet(10, brest, '2012-05-01'), pcaet(11, brest, '2019-06-01')],
      couvrants: [],
    });

    expect(applicable).toBeNull();
    expect(ids(historique)).toEqual([11, 10]);
  });
});

describe('getPagePcaetHistorique', () => {
  const propres = [
    pcaet(11, brest, '2019-06-01'),
    pcaet(12, brest, '2025-12-03', DemarchePcaetStatusEnum.PUBLIE),
    pcaet(10, brest, '2012-05-01'),
  ];

  it('PCAET en vigueur : adopté, sans lien de remplacement, avec ses précédents', () => {
    const page = getPagePcaetHistorique(12, { propres, couvrants: [] });

    expect(page.statut).toBe(PagePcaetStatutEnum.ADOPTE);
    expect(page.remplacePar).toBeNull();
    expect(ids(page.historique)).toEqual([11, 10]);
  });

  it('PCAET de l’historique : archivé, avec le lien vers le PCAET applicable', () => {
    const page = getPagePcaetHistorique(11, { propres, couvrants: [] });

    expect(page.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
    expect(page.remplacePar).toEqual({
      id: 12,
      titre: 'Plan Climat 12',
      adopteLe: '2025-12-03',
      porteur: { code: brest.code, nom: brest.nom },
    });
    expect(ids(page.historique)).toEqual([10]);
  });

  it('PCAET propre publié mais dépassé par un Supra : archivé, lien vers le Supra', () => {
    const page = getPagePcaetHistorique(20, {
      propres: [pcaet(20, cc, '2018-03-01', DemarchePcaetStatusEnum.PUBLIE)],
      couvrants: [
        pcaet(21, petr, '2024-05-15', DemarchePcaetStatusEnum.PUBLIE),
      ],
    });

    expect(page.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
    expect(page.remplacePar).toMatchObject({
      id: 21,
      porteur: { code: petr.code, nom: petr.nom },
    });
  });

  it('PCAET archivé sans PCAET applicable : archivé, sans lien', () => {
    const page = getPagePcaetHistorique(10, {
      propres: [pcaet(10, brest, '2012-05-01')],
      couvrants: [],
    });

    expect(page.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
    expect(page.remplacePar).toBeNull();
    expect(page.historique).toEqual([]);
  });
});

describe('toPagePcaetLien', () => {
  it('ne garde que les champs autorisés, champ par champ', () => {
    const candidat = {
      ...pcaet(11, brest, '2019-06-01'),
      description: 'Description interne',
      avisDeadlineAt: '2019-01-01T00:00:00Z',
      createdBy: '17440546-f389-4d4f-bfdb-b0c94a1bd0f9',
    };

    const lien = toPagePcaetLien(candidat);

    expect(Object.keys(lien).sort()).toEqual([
      'adopteLe',
      'id',
      'porteur',
      'titre',
    ]);
    expect(Object.keys(lien.porteur).sort()).toEqual(['code', 'nom']);
    expect(lien).toEqual({
      id: 11,
      titre: 'Plan Climat 11',
      adopteLe: '2019-06-01',
      porteur: { code: brest.code, nom: brest.nom },
    });
  });
});

describe('getLibellePcaetRemplacePar', () => {
  const lien = (adopteLe: string | null, porteur = brest) => ({
    id: 12,
    titre: 'Plan Climat',
    adopteLe,
    porteur: { code: porteur.code, nom: porteur.nom },
  });

  it('même porteur : l’année d’adoption', () => {
    expect(getLibellePcaetRemplacePar(lien('2025-12-03'), brest)).toBe(
      'PCAET archivé, remplacé par le PCAET 2025'
    );
  });

  it('Supra : l’année et le porteur', () => {
    expect(getLibellePcaetRemplacePar(lien('2024-05-15', petr), cc)).toBe(
      'PCAET archivé, remplacé par le PCAET 2024 porté par PETR du Pays de Brocéliande'
    );
  });

  it('sans date d’adoption : le PCAET en vigueur', () => {
    expect(getLibellePcaetRemplacePar(lien(null), brest)).toBe(
      'PCAET archivé, remplacé par le PCAET en vigueur'
    );
  });
});
