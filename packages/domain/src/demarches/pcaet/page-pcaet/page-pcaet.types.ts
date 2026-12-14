import type { IndicateurPeriodicite } from '../../../indicateurs/indicateur/indicateur-periodicite.schema';
import type {
  DemarchePcaetVulnerabiliteLigne,
  DemarchePcaetVulnerabiliteThematique,
} from '../diagnostic/demarche-pcaet-vulnerabilite.schema';
import type { ResumePcaetTerritoireCouvert } from '../fiche-collectivite/resume-pcaet.rules';

export const PagePcaetStatutEnum = {
  ADOPTE: 'adopte',
  ARCHIVE: 'archive',
} as const;

export const pagePcaetStatutValues = [
  PagePcaetStatutEnum.ADOPTE,
  PagePcaetStatutEnum.ARCHIVE,
] as const;

export type PagePcaetStatut = (typeof pagePcaetStatutValues)[number];

export const pagePcaetStatutLabels: Record<PagePcaetStatut, string> = {
  adopte: 'Adopté',
  archive: 'Archivé',
};

export type PagePcaetPorteur = {
  code: string;
  nom: string;
};

export type PagePcaetLien = {
  id: number;
  titre: string;
  adopteLe: string | null;
  porteur: PagePcaetPorteur;
};

export type PagePcaetEnTete = {
  id: number;
  titre: string;
  statut: PagePcaetStatut;
  lanceLe: string | null;
  deposeLe: string | null;
  modifieLe: string;
  adopteLe: string | null;
  pilotes: { nom: string }[];
  porteur: PagePcaetPorteur;
  territoireCouvert: ResumePcaetTerritoireCouvert;
  remplacePar: PagePcaetLien | null;
  historique: PagePcaetLien[];
};

export type PagePcaetApplicable = {
  id: number;
  porteur: PagePcaetPorteur;
};

export type PagePcaetIndicateur = {
  id: number;
  identifiantReferentiel: string;
  titre: string;
  unite: string;
  precision: number;
  periodicite: IndicateurPeriodicite;
  isApplicable: boolean;
};

export type PagePcaetIndicateurValeur = {
  id: number;
  indicateurId: number;
  dateValeur: string;
  periodicite: IndicateurPeriodicite;
  resultat: number | null;
  objectif: number | null;
};

export type PagePcaetVulnerabiliteThematique = Pick<
  DemarchePcaetVulnerabiliteThematique,
  'id' | 'code' | 'label' | 'parentId'
>;

export type PagePcaetDiagnostic = {
  indicateurs: PagePcaetIndicateur[];
  valeurs: PagePcaetIndicateurValeur[];
  vulnerabilite: {
    thematiques: PagePcaetVulnerabiliteThematique[];
    lignes: DemarchePcaetVulnerabiliteLigne[];
  };
};
