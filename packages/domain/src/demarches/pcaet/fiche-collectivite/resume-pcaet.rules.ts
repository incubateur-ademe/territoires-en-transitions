import {
  StatutEnum,
  type Statut,
} from '../../../plans/fiches/statut.enum.schema';
import {
  CollectivitePcaetObligationEnum,
  type CollectivitePcaetObligation,
} from '../collectivite-pcaet-obligation.enum.schema';
import type { PagePcaetPorteur } from '../page-pcaet/page-pcaet.types';
import type { PcaetPrecedent } from '../vue-nationale/pcaet-affichage-public.rules';
import {
  getPhrasePcaet,
  PcaetStatutPublicEnum,
  type EtapeDemarcheEnCours,
  type PcaetStatutPublic,
} from '../vue-nationale/pcaet-statut-public.rules';

export const DUREE_VALIDITE_PCAET_ANNEES = 6;

export const STATUTS_FICHE_ENGAGEE: readonly Statut[] = [
  StatutEnum.EN_COURS,
  StatutEnum.EN_RETARD,
  StatutEnum.REALISE,
];

export const ResumePcaetCouvertureEnum = {
  PROPRE: 'propre',
  COUVRANTE: 'couvrante',
} as const;

export const resumePcaetCouvertureValues = [
  ResumePcaetCouvertureEnum.PROPRE,
  ResumePcaetCouvertureEnum.COUVRANTE,
] as const;

export type ResumePcaetCouverture =
  (typeof resumePcaetCouvertureValues)[number];

export type ResumePcaetPeriode = { debut: number; fin: number };

export type ResumePcaetTerritoireCouvert = {
  nbCommunes: number;
  nbEpciCouvertes: number;
};

export type ResumePcaetApplicable = {
  id: number;
  titre: string;
  couverture: ResumePcaetCouverture;
  adopteLe: string | null;
  periode: ResumePcaetPeriode | null;
  porteur: PagePcaetPorteur;
  pilotes: { nom: string }[];
  territoireCouvert: ResumePcaetTerritoireCouvert;
  nbActions: number;
  partActionsEngagees: number | null;
};

export type ResumePcaetPrecedent = PcaetPrecedent & {
  porteur: PagePcaetPorteur | null;
};

export type ResumePcaetCollectivite = {
  statut: PcaetStatutPublic;
  etapeDemarche: EtapeDemarcheEnCours | null;
  dateTransmission: string | null;
  dateAdoption: string | null;
  obligation: CollectivitePcaetObligation | null;
  pcaet: ResumePcaetApplicable | null;
  precedent: ResumePcaetPrecedent | null;
};

export const getPeriodePcaet = (
  adopteLe: string | null
): ResumePcaetPeriode | null => {
  if (!adopteLe) return null;
  const debut = Number(adopteLe.slice(0, 4));
  return Number.isInteger(debut)
    ? { debut, fin: debut + DUREE_VALIDITE_PCAET_ANNEES }
    : null;
};

export const getActionsEngagees = (
  statuts: (Statut | null)[]
): { nbActions: number; partActionsEngagees: number | null } => {
  const nbActions = statuts.length;
  if (nbActions === 0) return { nbActions, partActionsEngagees: null };
  const nbEngagees = statuts.filter(
    (statut) => statut !== null && STATUTS_FICHE_ENGAGEE.includes(statut)
  ).length;
  return {
    nbActions,
    partActionsEngagees: Math.round((nbEngagees / nbActions) * 100),
  };
};

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export const formatDateLongue = (dateCivile: string): string => {
  const [annee, mois, jour] = dateCivile.slice(0, 10).split('-');
  return `${Number(jour)} ${MOIS[Number(mois) - 1]} ${annee}`;
};

const pluriel = (nombre: number, singulier: string, plurielForme: string) =>
  `${nombre} ${nombre > 1 ? plurielForme : singulier}`;

export const formatPeriodePcaet = ({ debut, fin }: ResumePcaetPeriode) =>
  `${debut}-${fin}`;

export const getLibelleTerritoireCouvert = ({
  nbCommunes,
  nbEpciCouvertes,
}: ResumePcaetTerritoireCouvert): string | null => {
  if (nbEpciCouvertes > 0) {
    return pluriel(nbEpciCouvertes, 'EPCI couverte', 'EPCI couvertes');
  }
  if (nbCommunes > 0) return pluriel(nbCommunes, 'commune', 'communes');
  return null;
};

export const getLibelleActions = ({
  nbActions,
  partActionsEngagees,
}: Pick<ResumePcaetApplicable, 'nbActions' | 'partActionsEngagees'>):
  | string
  | null => {
  if (nbActions === 0) return null;
  const actions = pluriel(nbActions, 'action', 'actions');
  return partActionsEngagees === null
    ? actions
    : `${actions}, ${partActionsEngagees} % engagée${nbActions > 1 ? 's' : ''}`;
};

export const getTitreResumePcaet = ({
  statut,
  pcaet,
}: ResumePcaetCollectivite): string => {
  if (!pcaet) {
    if (statut === PcaetStatutPublicEnum.ADOPTE) return 'PCAET adopté';
    if (statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS) {
      return 'PCAET en cours';
    }
    return 'Aucun PCAET adopté';
  }
  return pcaet.couverture === ResumePcaetCouvertureEnum.COUVRANTE
    ? `Couverte par le PCAET porté par ${pcaet.porteur.nom}`
    : pcaet.titre;
};

export const getPhraseResumePcaet = ({
  statut,
  etapeDemarche,
  dateTransmission,
  dateAdoption,
  obligation,
  pcaet,
}: ResumePcaetCollectivite): string =>
  getPhrasePcaet({
    statut,
    etapeDemarche,
    obligation,
    dateAdoption: pcaet?.adopteLe ?? dateAdoption,
    dateTransmission,
    porteur:
      pcaet?.couverture === ResumePcaetCouvertureEnum.COUVRANTE
        ? pcaet.porteur
        : null,
  });

export type ResumePcaetFait = { libelle: string; valeur: string };

const toFait = (libelle: string, valeur: string | null) =>
  valeur === null ? null : { libelle, valeur };

const getFaitsAdoptionSansPage = (dateAdoption: string): ResumePcaetFait[] => {
  const periode = getPeriodePcaet(dateAdoption);
  return [
    { libelle: 'Date d’adoption', valeur: formatDateLongue(dateAdoption) },
    ...(periode
      ? [{ libelle: 'Période', valeur: formatPeriodePcaet(periode) }]
      : []),
  ];
};

export const getFaitsResumePcaet = ({
  statut,
  dateAdoption,
  pcaet,
}: ResumePcaetCollectivite): ResumePcaetFait[] => {
  if (!pcaet) {
    return statut === PcaetStatutPublicEnum.ADOPTE && dateAdoption
      ? getFaitsAdoptionSansPage(dateAdoption)
      : [];
  }
  const faits: (ResumePcaetFait | null)[] = [
    pcaet.couverture === ResumePcaetCouvertureEnum.COUVRANTE
      ? { libelle: 'Porteur', valeur: pcaet.porteur.nom }
      : null,
    pcaet.adopteLe
      ? { libelle: 'Date d’adoption', valeur: formatDateLongue(pcaet.adopteLe) }
      : null,
    pcaet.periode
      ? { libelle: 'Période', valeur: formatPeriodePcaet(pcaet.periode) }
      : null,
    pcaet.couverture === ResumePcaetCouvertureEnum.PROPRE
      ? { libelle: 'Porteur', valeur: pcaet.porteur.nom }
      : null,
    pcaet.pilotes.length > 0
      ? {
          libelle: pcaet.pilotes.length > 1 ? 'Pilotes' : 'Pilote',
          valeur: pcaet.pilotes.map(({ nom }) => nom).join(', '),
        }
      : null,
    toFait(
      'Territoire couvert',
      getLibelleTerritoireCouvert(pcaet.territoireCouvert)
    ),
    toFait('Actions', getLibelleActions(pcaet)),
  ];
  return faits.filter((fait): fait is ResumePcaetFait => fait !== null);
};

const obligationCourte: Record<CollectivitePcaetObligation, string> = {
  [CollectivitePcaetObligationEnum.OBLIGATOIRE]: 'Collectivité obligée',
  [CollectivitePcaetObligationEnum.VOLONTAIRE]: 'Collectivité volontaire',
  [CollectivitePcaetObligationEnum.NON_OBLIGE]: 'Collectivité non obligée',
};

export const getCarteResumePcaet = (
  resume: ResumePcaetCollectivite
): { principal: string; secondaire: string | null } => {
  const { pcaet, obligation, statut } = resume;
  if (statut === PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE || !pcaet) {
    return {
      principal: obligation
        ? obligationCourte[obligation]
        : 'Aucun PCAET adopté',
      secondaire: obligation ? 'Aucun PCAET adopté pour le moment' : null,
    };
  }
  const secondaire = [
    pcaet.periode ? `Période ${formatPeriodePcaet(pcaet.periode)}` : null,
    pcaet.nbActions > 0 ? pluriel(pcaet.nbActions, 'action', 'actions') : null,
  ].filter((morceau): morceau is string => morceau !== null);
  if (pcaet.couverture === ResumePcaetCouvertureEnum.COUVRANTE) {
    return {
      principal: `Porté par ${pcaet.porteur.nom}`,
      secondaire: secondaire.length > 0 ? secondaire.join(' · ') : null,
    };
  }
  return {
    principal: pcaet.adopteLe
      ? `Adopté le ${formatDateLongue(pcaet.adopteLe)}`
      : 'Adopté',
    secondaire: secondaire.length > 0 ? secondaire.join(' · ') : null,
  };
};
