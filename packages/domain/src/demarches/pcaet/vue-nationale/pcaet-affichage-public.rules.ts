import {
  PcaetAvancementStatusEnum,
  type PcaetAvancementPublic,
} from '../avancement-public/pcaet-avancement-public.schema';
import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';
import { isDemarchePcaetEnCours } from '../workflow/demarche-pcaet-state';
import {
  comparePcaetPlusRecent,
  type PcaetApplicable,
} from './pcaet-applicable.rules';
import {
  formatMoisAnnee,
  PcaetStatutPublicEnum,
  type EtapeDemarcheEnCours,
  type PcaetStatutPublic,
} from './pcaet-statut-public.rules';

export type PcaetDemarcheDeposee = {
  id: number;
  status: DemarchePcaetStatus;
  createdAt: string;
  transmittedAt: string | null;
  adoptedAt: string | null;
  publishedAt: string | null;
};

export type PcaetPrecedent = {
  dateAdoption: string | null;
  pcaetId: number | null;
};

export type PcaetApplicableAffiche = Pick<PcaetApplicable, 'id' | 'adoptedAt'>;

export type PcaetAffichagePublic<
  A extends PcaetApplicableAffiche = PcaetApplicable
> = {
  statut: PcaetStatutPublic;
  etapeDemarche: EtapeDemarcheEnCours | null;
  dateTransmission: string | null;
  dateAdoption: string | null;
  applicable: A | null;
  precedent: PcaetPrecedent | null;
};

export type PcaetAffichagePublicEntree<A extends PcaetApplicableAffiche> = {
  demarches: PcaetDemarcheDeposee[];
  applicable: A | null;
  avancement: PcaetAvancementPublic | null;
};

type Candidat<A extends PcaetApplicableAffiche> = {
  rang: number;
  date: string | null;
  affichage: Omit<PcaetAffichagePublic<A>, 'precedent'>;
  adoption: PcaetPrecedent | null;
};

const RANG_ADOPTE = 4;

const RANG_ETAPE: Record<EtapeDemarcheEnCours, number> = {
  en_elaboration: 1,
  transmis_pour_avis: 2,
  instruit: 3,
  instruit_hors_plateforme: 3,
};

const toDate = (horodatage: string | null): string | null =>
  horodatage?.slice(0, 10) ?? null;

const estPlusRecente = (a: string | null, b: string | null): boolean =>
  a !== null && (b === null || a > b);

const compareAdoptionsDesc = (a: PcaetPrecedent, b: PcaetPrecedent): number => {
  if (estPlusRecente(a.dateAdoption, b.dateAdoption)) return -1;
  if (estPlusRecente(b.dateAdoption, a.dateAdoption)) return 1;
  return 0;
};

const candidatEnCours = <A extends PcaetApplicableAffiche>(
  etape: EtapeDemarcheEnCours,
  transmittedAt: string | null
): Candidat<A> => {
  const dateTransmission =
    etape === DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS
      ? toDate(transmittedAt)
      : null;
  return {
    rang: RANG_ETAPE[etape],
    date: dateTransmission,
    affichage: {
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: etape,
      dateTransmission,
      dateAdoption: null,
      applicable: null,
    },
    adoption: null,
  };
};

const getDerniereDemarche = (demarches: PcaetDemarcheDeposee[]) =>
  demarches
    .filter(({ status }) => status !== DemarchePcaetStatusEnum.ARCHIVE)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)[0] ??
  null;

const getDernierArchive = (demarches: PcaetDemarcheDeposee[]) =>
  demarches
    .filter(({ status }) => status === DemarchePcaetStatusEnum.ARCHIVE)
    .sort(comparePcaetPlusRecent)[0] ?? null;

const getCandidatPlateforme = <A extends PcaetApplicableAffiche>(
  derniere: PcaetDemarcheDeposee | null,
  applicable: A | null
): Candidat<A> | null => {
  if (derniere && isDemarchePcaetEnCours(derniere.status)) {
    return candidatEnCours<A>(
      derniere.status as EtapeDemarcheEnCours,
      derniere.transmittedAt
    );
  }
  if (!applicable) return null;
  const adoption = {
    dateAdoption: applicable.adoptedAt,
    pcaetId: applicable.id,
  };
  return {
    rang: RANG_ADOPTE,
    date: applicable.adoptedAt,
    affichage: {
      statut: PcaetStatutPublicEnum.ADOPTE,
      etapeDemarche: null,
      dateTransmission: null,
      dateAdoption: applicable.adoptedAt,
      applicable,
    },
    adoption,
  };
};

const getCandidatSaisie = <A extends PcaetApplicableAffiche>(
  avancement: PcaetAvancementPublic | null
): Candidat<A> | null => {
  if (!avancement) return null;
  if (avancement.status !== PcaetAvancementStatusEnum.ADOPTE) {
    return candidatEnCours<A>(avancement.status, avancement.transmittedAt);
  }
  return {
    rang: RANG_ADOPTE,
    date: avancement.adoptedAt,
    affichage: {
      statut: PcaetStatutPublicEnum.ADOPTE,
      etapeDemarche: null,
      dateTransmission: null,
      dateAdoption: avancement.adoptedAt,
      applicable: null,
    },
    adoption: { dateAdoption: avancement.adoptedAt, pcaetId: null },
  };
};

const estRemplaceeParUneDemarche = (
  avancement: PcaetAvancementPublic | null,
  derniere: PcaetDemarcheDeposee | null
): boolean =>
  avancement?.status === PcaetAvancementStatusEnum.ADOPTE &&
  derniere !== null &&
  estPlusRecente(toDate(derniere.createdAt), avancement.adoptedAt);

const choisirCandidat = <A extends PcaetApplicableAffiche>(
  plateforme: Candidat<A> | null,
  saisie: Candidat<A> | null
): Candidat<A> | null => {
  if (!saisie) return plateforme;
  if (!plateforme) return saisie;
  if (saisie.rang !== plateforme.rang) {
    return saisie.rang > plateforme.rang ? saisie : plateforme;
  }
  return estPlusRecente(saisie.date, plateforme.date) ? saisie : plateforme;
};

const getPrecedent = <A extends PcaetApplicableAffiche>(
  retenu: Candidat<A>,
  adoptions: (PcaetPrecedent | null)[]
): PcaetPrecedent | null =>
  adoptions
    .filter(
      (adoption): adoption is PcaetPrecedent =>
        adoption !== null &&
        adoption !== retenu.adoption &&
        (retenu.rang < RANG_ADOPTE ||
          estPlusRecente(retenu.date, adoption.dateAdoption))
    )
    .sort(compareAdoptionsDesc)[0] ?? null;

const AFFICHAGE_VIDE = {
  etapeDemarche: null,
  dateTransmission: null,
  applicable: null,
  precedent: null,
} as const;

export const getAffichagePublicPcaet = <A extends PcaetApplicableAffiche>({
  demarches,
  applicable,
  avancement,
}: PcaetAffichagePublicEntree<A>): PcaetAffichagePublic<A> => {
  const derniere = getDerniereDemarche(demarches);
  const dernierArchive = getDernierArchive(demarches);
  const plateforme = getCandidatPlateforme(derniere, applicable);
  const saisie = getCandidatSaisie<A>(avancement);
  const saisieRemplacee = estRemplaceeParUneDemarche(avancement, derniere);
  const retenu = choisirCandidat(
    plateforme,
    saisieRemplacee && plateforme ? null : saisie
  );

  if (!retenu) {
    return dernierArchive
      ? {
          ...AFFICHAGE_VIDE,
          statut: PcaetStatutPublicEnum.ARCHIVE,
          dateAdoption: dernierArchive.adoptedAt,
        }
      : {
          ...AFFICHAGE_VIDE,
          statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
          dateAdoption: null,
        };
  }

  if (retenu.affichage.applicable) {
    return { ...retenu.affichage, precedent: null };
  }

  return {
    ...retenu.affichage,
    precedent: getPrecedent(retenu, [
      applicable
        ? { dateAdoption: applicable.adoptedAt, pcaetId: applicable.id }
        : null,
      dernierArchive
        ? { dateAdoption: dernierArchive.adoptedAt, pcaetId: dernierArchive.id }
        : null,
      saisie?.adoption ?? null,
    ]),
  };
};

export const getMentionPrecedent = (
  precedent: PcaetPrecedent | null
): string | null => {
  if (!precedent) return null;
  return precedent.dateAdoption
    ? `PCAET précédent adopté en ${formatMoisAnnee(precedent.dateAdoption)}.`
    : 'PCAET précédent adopté.';
};
