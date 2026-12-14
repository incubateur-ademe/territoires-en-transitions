import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';

export type PcaetPorteur = { id: number; nom: string };

export type PcaetCandidat = {
  id: number;
  status: DemarchePcaetStatus;
  adoptedAt: string | null;
  publishedAt: string | null;
  porteur: PcaetPorteur;
};

export type PcaetApplicableEntree = {
  propres: PcaetCandidat[];
  couvrants: PcaetCandidat[];
  epciDeLaCommune?: PcaetApplicableEntree;
};

export type PcaetApplicable = PcaetCandidat & { couvrant: boolean };

export const comparePcaetPlusRecent = (
  a: Pick<PcaetCandidat, 'adoptedAt' | 'publishedAt' | 'id'>,
  b: Pick<PcaetCandidat, 'adoptedAt' | 'publishedAt' | 'id'>
): number =>
  compareDatesDesc(a.adoptedAt, b.adoptedAt) ||
  compareDatesDesc(a.publishedAt, b.publishedAt) ||
  b.id - a.id;

const compareDatesDesc = (a: string | null, b: string | null): number => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? 1 : -1;
};

const enVigueur = (candidat: PcaetCandidat) =>
  candidat.status === DemarchePcaetStatusEnum.PUBLIE;

const listCandidats = ({
  propres,
  couvrants,
  epciDeLaCommune,
}: PcaetApplicableEntree): PcaetApplicable[] => [
  ...propres.map((candidat) => ({ ...candidat, couvrant: false })),
  ...couvrants.map((candidat) => ({ ...candidat, couvrant: true })),
  ...(epciDeLaCommune
    ? listCandidats(epciDeLaCommune).map((candidat) => ({
        ...candidat,
        couvrant: true,
      }))
    : []),
];

export const getPcaetApplicable = (
  entree: PcaetApplicableEntree
): PcaetApplicable | null =>
  listCandidats(entree).filter(enVigueur).sort(comparePcaetPlusRecent)[0] ??
  null;
