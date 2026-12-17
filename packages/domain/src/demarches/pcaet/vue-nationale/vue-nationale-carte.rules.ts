import { CollectivitePcaetObligationEnum } from '../collectivite-pcaet-obligation.enum.schema';
import { PcaetStatutPublicEnum } from './pcaet-statut-public.rules';
import type { VueNationalePcaetLigne } from './vue-nationale-pcaet.rules';
import {
  getContourSupra,
  type VueNationaleContourSupra,
} from './vue-nationale-supra.rules';

type Position = [number, number];

export type VueNationaleContour =
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };

export type VueNationaleContoursEpci = Record<string, VueNationaleContour>;

export const CONTOURS_EPCI_FICHIER = 'contours-epci-2026.json';

export type VueNationaleEmprise = {
  ouest: number;
  sud: number;
  est: number;
  nord: number;
};

export type VueNationaleLigneCarte = VueNationalePcaetLigne & {
  contour: VueNationaleContour | null;
  contourSupra: VueNationaleContourSupra | null;
  emprise: VueNationaleEmprise | null;
};

export const CategorieCarteEnum = {
  ADOPTE: 'adopte',
  DEMARCHE_EN_COURS: 'demarche_en_cours',
  ARCHIVE: 'archive',
  OBLIGEE_SANS_PCAET: 'obligee_sans_pcaet',
  NON_OBLIGEE: 'non_obligee',
} as const;

export const categorieCarteValues = [
  CategorieCarteEnum.ADOPTE,
  CategorieCarteEnum.DEMARCHE_EN_COURS,
  CategorieCarteEnum.ARCHIVE,
  CategorieCarteEnum.OBLIGEE_SANS_PCAET,
  CategorieCarteEnum.NON_OBLIGEE,
] as const;

export type CategorieCarte = (typeof categorieCarteValues)[number];

export const categorieCarteLabels: Record<CategorieCarte, string> = {
  adopte: 'Adopté',
  demarche_en_cours: 'Démarche en cours',
  archive: 'Archivé',
  obligee_sans_pcaet: 'Obligée, aucun PCAET adopté',
  non_obligee: 'Non obligée, pas de PCAET',
};

export const getCategorieCarte = ({
  statut,
  obligation,
}: Pick<VueNationalePcaetLigne, 'statut' | 'obligation'>): CategorieCarte => {
  if (statut === PcaetStatutPublicEnum.ADOPTE) return CategorieCarteEnum.ADOPTE;
  if (statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS) {
    return CategorieCarteEnum.DEMARCHE_EN_COURS;
  }
  if (statut === PcaetStatutPublicEnum.ARCHIVE) {
    return CategorieCarteEnum.ARCHIVE;
  }
  return obligation === CollectivitePcaetObligationEnum.NON_OBLIGE
    ? CategorieCarteEnum.NON_OBLIGEE
    : CategorieCarteEnum.OBLIGEE_SANS_PCAET;
};

const anneauxDuContour = (contour: VueNationaleContour): Position[][] =>
  contour.type === 'Polygon' ? contour.coordinates : contour.coordinates.flat();

const getEmprisePositions = (
  positions: Position[]
): VueNationaleEmprise | null => {
  if (positions.length === 0) return null;
  return positions.reduce<VueNationaleEmprise>(
    (emprise, [longitude, latitude]) => ({
      ouest: Math.min(emprise.ouest, longitude),
      sud: Math.min(emprise.sud, latitude),
      est: Math.max(emprise.est, longitude),
      nord: Math.max(emprise.nord, latitude),
    }),
    { ouest: Infinity, sud: Infinity, est: -Infinity, nord: -Infinity }
  );
};

export const getEmpriseContour = (
  contour: VueNationaleContour
): VueNationaleEmprise | null =>
  getEmprisePositions(anneauxDuContour(contour).flat());

export const toLignesCarte = (
  lignes: VueNationalePcaetLigne[],
  contoursEpci: VueNationaleContoursEpci
): VueNationaleLigneCarte[] =>
  lignes.map((ligne) => {
    const contour = ligne.epciCouvertes
      ? null
      : contoursEpci[ligne.code] ?? null;
    const contourSupra = ligne.epciCouvertes
      ? getContourSupra(
          ligne.epciCouvertes.flatMap(({ code }) => {
            const contourEpci = contoursEpci[code];
            return contourEpci ? [contourEpci] : [];
          })
        )
      : null;
    return {
      ...ligne,
      contour,
      contourSupra,
      emprise: contour
        ? getEmpriseContour(contour)
        : getEmprisePositions(contourSupra?.coordinates.flat() ?? []),
    };
  });

export const unirEmprises = (
  emprises: VueNationaleEmprise[]
): VueNationaleEmprise | null =>
  emprises.length === 0
    ? null
    : emprises.reduce((a, b) => ({
        ouest: Math.min(a.ouest, b.ouest),
        sud: Math.min(a.sud, b.sud),
        est: Math.max(a.est, b.est),
        nord: Math.max(a.nord, b.nord),
      }));

export const intersecteEmprise = (
  a: VueNationaleEmprise,
  b: VueNationaleEmprise
): boolean =>
  a.ouest <= b.est && b.ouest <= a.est && a.sud <= b.nord && b.sud <= a.nord;

export const TERRITOIRES_OUTRE_MER = [
  'Guadeloupe',
  'Martinique',
  'Guyane',
  'La Réunion',
  'Mayotte',
] as const;

export const TERRITOIRE_HEXAGONE = 'Hexagone et Corse';

export const territoireCarteValues = [
  TERRITOIRE_HEXAGONE,
  ...TERRITOIRES_OUTRE_MER,
] as const;

export type TerritoireCarte = (typeof territoireCarteValues)[number];

export const estDansTerritoire = (
  ligne: VueNationalePcaetLigne,
  territoire: TerritoireCarte
) =>
  territoire === TERRITOIRE_HEXAGONE
    ? !TERRITOIRES_OUTRE_MER.some((region) => region === ligne.region)
    : ligne.region === territoire;

export const getEmpriseTerritoire = (
  lignes: VueNationaleLigneCarte[],
  territoire: TerritoireCarte
): VueNationaleEmprise | null =>
  unirEmprises(
    lignes.flatMap((ligne) =>
      ligne.emprise && estDansTerritoire(ligne, territoire)
        ? [ligne.emprise]
        : []
    )
  );

export const listLignesVisibles = <
  T extends { code: string; emprise: VueNationaleEmprise | null }
>(
  lignes: T[],
  zoneVisible: VueNationaleEmprise | null,
  codeSelectionne: string | null
): T[] =>
  lignes.filter(
    (ligne) =>
      ligne.code === codeSelectionne ||
      (ligne.emprise !== null &&
        (zoneVisible === null || intersecteEmprise(ligne.emprise, zoneVisible)))
  );
