import { describe, expect, it } from 'vitest';
import {
  PcaetAvancementStatusEnum,
  type PcaetAvancementPublic,
} from '../avancement-public/pcaet-avancement-public.schema';
import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';
import {
  getPcaetApplicable,
  type PcaetCandidat,
} from './pcaet-applicable.rules';
import {
  getAffichagePublicPcaet,
  type PcaetDemarcheDeposee,
} from './pcaet-affichage-public.rules';
import { PcaetStatutPublicEnum } from './pcaet-statut-public.rules';

const demarche = (
  id: number,
  status: DemarchePcaetStatus,
  {
    createdAt,
    transmittedAt = null,
    adoptedAt = null,
  }: {
    createdAt: string;
    transmittedAt?: string | null;
    adoptedAt?: string | null;
  }
): PcaetDemarcheDeposee => ({
  id,
  status,
  createdAt,
  transmittedAt,
  adoptedAt,
  publishedAt: adoptedAt,
});

const toCandidat = (depot: PcaetDemarcheDeposee): PcaetCandidat => ({
  id: depot.id,
  status: depot.status,
  adoptedAt: depot.adoptedAt,
  publishedAt: depot.publishedAt,
  porteur: { id: 1, nom: 'CC de Y' },
});

const afficher = (
  demarches: PcaetDemarcheDeposee[],
  avancement: PcaetAvancementPublic | null = null
) =>
  getAffichagePublicPcaet({
    demarches,
    applicable: getPcaetApplicable({
      propres: demarches.map(toCandidat),
      couvrants: [],
    }),
    avancement,
  });

const saisie = (
  status: PcaetAvancementPublic['status'],
  date: string | null = null
): PcaetAvancementPublic => ({
  status,
  transmittedAt:
    status === PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS ? date : null,
  adoptedAt: status === PcaetAvancementStatusEnum.ADOPTE ? date : null,
});

describe('getAffichagePublicPcaet', () => {
  it('Dépôt bloqué : la saisie « Adopté » gagne, sans page', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS, {
          createdAt: '2023-02-01T10:00:00Z',
          transmittedAt: '2024-01-10T10:00:00Z',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.ADOPTE, '2025-09-15')
    );
    expect(affichage).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      dateAdoption: '2025-09-15',
      applicable: null,
      precedent: null,
    });
  });

  it('Exemple du ticket : la plateforme adoptée gagne sur une saisie « Instruit »', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
          createdAt: '2024-05-01T10:00:00Z',
          adoptedAt: '2026-03-12',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.INSTRUIT)
    );
    expect(affichage.statut).toBe(PcaetStatutPublicEnum.ADOPTE);
    expect(affichage.applicable?.id).toBe(1);
    expect(affichage.precedent).toBeNull();
  });

  it('Renouvellement sur la plateforme : la démarche en cours s’affiche, l’ancien PCAET devient précédent avec sa page', () => {
    const affichage = afficher([
      demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
        createdAt: '2016-01-01T10:00:00Z',
        adoptedAt: '2017-10-05',
      }),
      demarche(2, DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS, {
        createdAt: '2025-01-01T10:00:00Z',
        transmittedAt: '2026-06-04T09:00:00Z',
      }),
    ]);
    expect(affichage).toEqual({
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
      dateTransmission: '2026-06-04',
      dateAdoption: null,
      applicable: null,
      precedent: { dateAdoption: '2017-10-05', pcaetId: 1 },
    });
  });

  it('Ancien PCAET connu de la saisie seule, nouveau sur la plateforme : la démarche s’affiche, la saisie devient précédent sans page', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.EN_ELABORATION, {
          createdAt: '2027-02-01T10:00:00Z',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.ADOPTE, '2021-06-30')
    );
    expect(affichage).toMatchObject({
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: DemarchePcaetStatusEnum.EN_ELABORATION,
      precedent: { dateAdoption: '2021-06-30', pcaetId: null },
    });
  });

  it('Deux adoptions : la plus récente gagne, l’autre devient précédent', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
          createdAt: '2017-01-01T10:00:00Z',
          adoptedAt: '2018-04-02',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.ADOPTE, '2024-03-12')
    );
    expect(affichage).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      dateAdoption: '2024-03-12',
      applicable: null,
      precedent: { dateAdoption: '2018-04-02', pcaetId: 1 },
    });
  });

  it('Rien sur la plateforme : la saisie s’affiche', () => {
    expect(
      afficher([], saisie(PcaetAvancementStatusEnum.ADOPTE, '2024-03-12'))
    ).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      dateAdoption: '2024-03-12',
      precedent: null,
    });
  });

  it('La plateforme rattrape une saisie de même date : la plateforme gagne', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
          createdAt: '2025-01-01T10:00:00Z',
          adoptedAt: '2026-03-12',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.ADOPTE, '2026-03-12')
    );
    expect(affichage.applicable?.id).toBe(1);
    expect(affichage.precedent).toBeNull();
  });

  it('Saisie en retard sur la plateforme : la plateforme gagne', () => {
    const affichage = afficher(
      [
        demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
          createdAt: '2025-01-01T10:00:00Z',
          adoptedAt: '2026-03-12',
        }),
      ],
      saisie(PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS, '2026-06-01')
    );
    expect(affichage.statut).toBe(PcaetStatutPublicEnum.ADOPTE);
  });

  it('Sans saisie : le statut de la plateforme', () => {
    expect(
      afficher([
        demarche(1, DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS, {
          createdAt: '2025-01-01T10:00:00Z',
          transmittedAt: '2025-06-01T10:00:00Z',
        }),
      ])
    ).toMatchObject({
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
      dateTransmission: '2025-06-01',
    });
  });

  it('À statut égal, la date la plus récente gagne', () => {
    expect(
      afficher(
        [
          demarche(1, DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS, {
            createdAt: '2023-01-01T10:00:00Z',
            transmittedAt: '2024-01-10T10:00:00Z',
          }),
        ],
        saisie(PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS, '2026-02-01')
      ).dateTransmission
    ).toBe('2026-02-01');
  });

  it('À statut égal sans date, la plateforme gagne', () => {
    expect(
      afficher(
        [
          demarche(1, DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME, {
            createdAt: '2023-01-01T10:00:00Z',
          }),
        ],
        saisie(PcaetAvancementStatusEnum.INSTRUIT)
      ).etapeDemarche
    ).toBe(DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME);
  });

  it('Cas limite : une démarche créée après une saisie « Adopté » pour déposer le même PCAET s’affiche jusqu’à sa publication', () => {
    const avancement = saisie(PcaetAvancementStatusEnum.ADOPTE, '2025-09-15');
    expect(
      afficher(
        [
          demarche(1, DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME, {
            createdAt: '2026-01-20T10:00:00Z',
          }),
        ],
        avancement
      )
    ).toMatchObject({
      etapeDemarche: DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME,
      precedent: { dateAdoption: '2025-09-15', pcaetId: null },
    });
    expect(
      afficher(
        [
          demarche(1, DemarchePcaetStatusEnum.PUBLIE, {
            createdAt: '2026-01-20T10:00:00Z',
            adoptedAt: '2025-09-15',
          }),
        ],
        avancement
      )
    ).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      precedent: null,
    });
  });

  it('Une saisie en cours l’emporte sur un PCAET archivé, qui devient précédent', () => {
    expect(
      afficher(
        [
          demarche(1, DemarchePcaetStatusEnum.ARCHIVE, {
            createdAt: '2014-01-01T10:00:00Z',
            adoptedAt: '2015-05-05',
          }),
        ],
        saisie(PcaetAvancementStatusEnum.EN_ELABORATION)
      )
    ).toMatchObject({
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      precedent: { dateAdoption: '2015-05-05', pcaetId: 1 },
    });
  });

  it('Archivé, puis aucun PCAET, sans saisie', () => {
    expect(
      afficher([
        demarche(1, DemarchePcaetStatusEnum.ARCHIVE, {
          createdAt: '2014-01-01T10:00:00Z',
          adoptedAt: '2015-05-05',
        }),
      ])
    ).toMatchObject({
      statut: PcaetStatutPublicEnum.ARCHIVE,
      dateAdoption: '2015-05-05',
    });
    expect(afficher([]).statut).toBe(PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE);
  });
});
