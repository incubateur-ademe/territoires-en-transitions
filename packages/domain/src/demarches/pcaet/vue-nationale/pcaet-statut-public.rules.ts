import type { CollectiviteNatureType } from '../../../collectivites/collectivite-banatic-type.enum';
import {
  CollectivitePcaetObligationEnum,
  type CollectivitePcaetObligation,
} from '../collectivite-pcaet-obligation.enum.schema';
import type { DemarchePcaetObligation } from '../demarche-pcaet-obligation.enum.schema';
import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';
import { getObligationAssujettissement } from '../pcaet-assujettissement.rules';
import { estNatureSupraPcaet } from '../pcaet-porteur-supra.rules';
import {
  DEMARCHE_PCAET_EN_COURS_STATUSES,
  isDemarchePcaetEnCours,
} from '../workflow/demarche-pcaet-state';
import type { PcaetApplicable } from './pcaet-applicable.rules';

export const PcaetStatutPublicEnum = {
  ADOPTE: 'adopte',
  DEMARCHE_EN_COURS: 'demarche_en_cours',
  ARCHIVE: 'archive',
  AUCUN_PCAET_ADOPTE: 'aucun_pcaet_adopte',
} as const;

export const pcaetStatutPublicValues = [
  PcaetStatutPublicEnum.ADOPTE,
  PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
  PcaetStatutPublicEnum.ARCHIVE,
  PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
] as const;

export type PcaetStatutPublic = (typeof pcaetStatutPublicValues)[number];

export const pcaetStatutPublicLabels: Record<PcaetStatutPublic, string> = {
  adopte: 'Adopté',
  demarche_en_cours: 'Démarche en cours',
  archive: 'Archivé',
  aucun_pcaet_adopte: 'Aucun PCAET adopté',
};

export type EtapeDemarcheEnCours =
  (typeof DEMARCHE_PCAET_EN_COURS_STATUSES)[number];

export const etapeDemarcheEnCoursValues = DEMARCHE_PCAET_EN_COURS_STATUSES;

export const etapeDemarcheEnCoursLabels: Record<EtapeDemarcheEnCours, string> =
  {
    en_elaboration: 'En élaboration',
    transmis_pour_avis: 'Transmis pour avis',
    instruit: 'Instruit',
    instruit_hors_plateforme: 'Instruit hors plateforme',
  };

export const pcaetObligationPublicLabels: Record<
  CollectivitePcaetObligation,
  string
> = {
  obligatoire: 'Obligée',
  volontaire: 'Volontaire',
  non_oblige: 'Non obligée',
};

export const getEtapeDemarcheEnCours = (
  statutsPropres: DemarchePcaetStatus[]
): EtapeDemarcheEnCours | null =>
  statutsPropres.find((statut): statut is EtapeDemarcheEnCours =>
    isDemarchePcaetEnCours(statut)
  ) ?? null;

export const getStatutPublicPcaet = ({
  applicable,
  statutsPropres,
}: {
  applicable: PcaetApplicable | null;
  statutsPropres: DemarchePcaetStatus[];
}): PcaetStatutPublic => {
  if (applicable) return PcaetStatutPublicEnum.ADOPTE;
  if (getEtapeDemarcheEnCours(statutsPropres)) {
    return PcaetStatutPublicEnum.DEMARCHE_EN_COURS;
  }
  if (statutsPropres.includes(DemarchePcaetStatusEnum.ARCHIVE)) {
    return PcaetStatutPublicEnum.ARCHIVE;
  }
  return PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE;
};

export const getObligationPublique = ({
  obligationDemarche,
  natureInsee,
  population,
}: {
  obligationDemarche: DemarchePcaetObligation | null;
  natureInsee: CollectiviteNatureType | null;
  population: number | null;
}): CollectivitePcaetObligation | null => {
  if (estNatureSupraPcaet(natureInsee)) return null;
  return (
    obligationDemarche ??
    getObligationAssujettissement({ natureInsee, population })
  );
};

const MOIS_ABREGES = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export const formatMoisAnnee = (dateCivile: string): string => {
  const [annee, mois] = dateCivile.split('-');
  return `${MOIS_ABREGES[Number(mois) - 1]} ${annee}`;
};

export type PhrasePcaetEntree = {
  statut: PcaetStatutPublic;
  etapeDemarche: EtapeDemarcheEnCours | null;
  obligation: CollectivitePcaetObligation | null;
  dateAdoption: string | null;
  dateTransmission?: string | null;
  porteur: { nom: string } | null;
};

const phrasesEtapeEnCours: Record<EtapeDemarcheEnCours, string> = {
  en_elaboration: 'PCAET en cours d’élaboration.',
  transmis_pour_avis: 'PCAET transmis pour avis.',
  instruit: 'Instruction terminée, pas encore adopté.',
  instruit_hors_plateforme: 'Instruit hors plateforme, pas encore adopté.',
};

export const getPhrasePcaet = ({
  statut,
  etapeDemarche,
  obligation,
  dateAdoption,
  dateTransmission,
  porteur,
}: PhrasePcaetEntree): string => {
  if (statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS) {
    if (
      etapeDemarche === DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS &&
      dateTransmission
    ) {
      return `PCAET transmis pour avis en ${formatMoisAnnee(
        dateTransmission
      )}.`;
    }
    return etapeDemarche
      ? phrasesEtapeEnCours[etapeDemarche]
      : 'Démarche PCAET en cours.';
  }
  if (statut === PcaetStatutPublicEnum.ARCHIVE) {
    return dateAdoption
      ? `Dernier PCAET adopté en ${formatMoisAnnee(dateAdoption)}, archivé.`
      : 'Dernier PCAET archivé.';
  }
  if (statut === PcaetStatutPublicEnum.ADOPTE) {
    if (porteur) {
      return dateAdoption
        ? `Porté par ${porteur.nom}, adopté en ${dateAdoption.slice(0, 4)}.`
        : `Porté par ${porteur.nom}.`;
    }
    return dateAdoption
      ? `Adopté en ${formatMoisAnnee(dateAdoption)}, en cours de mise en œuvre.`
      : 'Adopté, en cours de mise en œuvre.';
  }
  if (obligation === CollectivitePcaetObligationEnum.NON_OBLIGE) {
    return 'Collectivité non soumise à l’obligation de PCAET.';
  }
  if (obligation === CollectivitePcaetObligationEnum.OBLIGATOIRE) {
    return 'Collectivité obligée, aucun PCAET adopté sur la plateforme.';
  }
  return 'Aucun PCAET adopté sur la plateforme.';
};
