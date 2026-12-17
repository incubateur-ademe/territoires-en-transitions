import type { CollectiviteNatureType } from '../../../collectivites/collectivite-banatic-type.enum';
import {
  CollectivitePcaetObligationEnum,
  type CollectivitePcaetObligation,
} from '../collectivite-pcaet-obligation.enum.schema';
import {
  PcaetStatutPublicEnum,
  type EtapeDemarcheEnCours,
  type PcaetStatutPublic,
} from './pcaet-statut-public.rules';
import type { PcaetPrecedent } from './pcaet-affichage-public.rules';
import {
  correspondFiltresLabels,
  getNiveauLabel,
  type ReferentielLabel,
  type VueNationaleFiltresLabels,
  type VueNationaleLabel,
} from './vue-nationale-labels.rules';

export type VueNationalePorteur = {
  code: string | null;
  nom: string;
  nature: CollectiviteNatureType | null;
};

export type VueNationaleEpciCouverte = { code: string; nom: string };

export type VueNationalePcaetLigne = {
  code: string;
  nom: string;
  nature: CollectiviteNatureType | null;
  region: string | null;
  departement: string | null;
  population: number | null;
  statut: PcaetStatutPublic;
  etapeDemarche: EtapeDemarcheEnCours | null;
  obligation: CollectivitePcaetObligation | null;
  dateAdoption: string | null;
  dateTransmission: string | null;
  porteur: VueNationalePorteur | null;
  epciCouvertes: VueNationaleEpciCouverte[] | null;
  pcaetId: number | null;
  precedent: PcaetPrecedent | null;
  labels: VueNationaleLabel[];
};

export const VueNationaleModeEnum = {
  PCAET: 'pcaet',
  LABELS: 'labels',
  ACTIVES: 'actives',
} as const;

export const vueNationaleModeValues = [
  VueNationaleModeEnum.PCAET,
  VueNationaleModeEnum.LABELS,
  VueNationaleModeEnum.ACTIVES,
] as const;

export type VueNationaleMode = (typeof vueNationaleModeValues)[number];

export const VueNationaleTriEnum = {
  RECENT: 'recent',
  POPULATION: 'population',
  NOM: 'nom',
  NIVEAU: 'niveau',
} as const;

export const vueNationaleTriValues = [
  VueNationaleTriEnum.RECENT,
  VueNationaleTriEnum.POPULATION,
  VueNationaleTriEnum.NOM,
  VueNationaleTriEnum.NIVEAU,
] as const;

export type VueNationaleTri = (typeof vueNationaleTriValues)[number];

export const vueNationaleTriLabels: Record<VueNationaleTri, string> = {
  recent: 'PCAET les plus récents',
  population: 'Population',
  nom: 'Nom (A à Z)',
  niveau: 'Meilleur label',
};

export const vueNationaleTrisParMode: Record<
  VueNationaleMode,
  readonly VueNationaleTri[]
> = {
  pcaet: [
    VueNationaleTriEnum.RECENT,
    VueNationaleTriEnum.POPULATION,
    VueNationaleTriEnum.NOM,
  ],
  labels: [
    VueNationaleTriEnum.NIVEAU,
    VueNationaleTriEnum.POPULATION,
    VueNationaleTriEnum.NOM,
  ],
  actives: [VueNationaleTriEnum.POPULATION, VueNationaleTriEnum.NOM],
};

export const getTriVueNationale = (
  mode: VueNationaleMode,
  tri: VueNationaleTri | null
): VueNationaleTri => {
  const tris = vueNationaleTrisParMode[mode];
  return tri && tris.includes(tri) ? tri : tris[0];
};

export type VueNationaleFiltres = VueNationaleFiltresLabels & {
  recherche: string;
  statut: PcaetStatutPublic | null;
  obligation: CollectivitePcaetObligation | null;
  nature: CollectiviteNatureType | null;
  region: string | null;
  departement: string | null;
};

export const normalizeRecherche = (texte: string): string =>
  texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase()
    .trim();

const correspond = (
  ligne: VueNationalePcaetLigne,
  filtres: VueNationaleFiltres,
  recherche: string
): boolean =>
  (!recherche || normalizeRecherche(ligne.nom).includes(recherche)) &&
  (!filtres.statut || ligne.statut === filtres.statut) &&
  (!filtres.obligation || ligne.obligation === filtres.obligation) &&
  (!filtres.nature || ligne.nature === filtres.nature) &&
  (!filtres.region || ligne.region === filtres.region) &&
  (!filtres.departement || ligne.departement === filtres.departement) &&
  correspondFiltresLabels(ligne.labels, filtres);

const compareNom = (a: VueNationalePcaetLigne, b: VueNationalePcaetLigne) =>
  a.nom.localeCompare(b.nom, 'fr');

const comparePopulation = (
  a: VueNationalePcaetLigne,
  b: VueNationalePcaetLigne
) => (b.population ?? -1) - (a.population ?? -1);

const RANGS_STATUT: Record<PcaetStatutPublic, number> = {
  adopte: 0,
  demarche_en_cours: 1,
  archive: 2,
  aucun_pcaet_adopte: 3,
};

const rangStatut = (ligne: VueNationalePcaetLigne) =>
  RANGS_STATUT[ligne.statut] +
  (ligne.statut === PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE &&
  ligne.obligation === CollectivitePcaetObligationEnum.NON_OBLIGE
    ? 1
    : 0);

const compareDateAdoption = (
  a: VueNationalePcaetLigne,
  b: VueNationalePcaetLigne
) => (b.dateAdoption ?? '').localeCompare(a.dateAdoption ?? '');

type Comparateur = (
  a: VueNationalePcaetLigne,
  b: VueNationalePcaetLigne
) => number;

const getComparateur = (
  tri: VueNationaleTri,
  referentiel: ReferentielLabel | null
): Comparateur => {
  switch (tri) {
    case VueNationaleTriEnum.RECENT:
      return (a, b) =>
        rangStatut(a) - rangStatut(b) ||
        compareDateAdoption(a, b) ||
        comparePopulation(a, b) ||
        compareNom(a, b);
    case VueNationaleTriEnum.POPULATION:
      return (a, b) => comparePopulation(a, b) || compareNom(a, b);
    case VueNationaleTriEnum.NIVEAU:
      return (a, b) =>
        getNiveauLabel(b.labels, referentiel) -
          getNiveauLabel(a.labels, referentiel) ||
        comparePopulation(a, b) ||
        compareNom(a, b);
    case VueNationaleTriEnum.NOM:
      return compareNom;
  }
};

export const filterAndSortVueNationale = <T extends VueNationalePcaetLigne>(
  lignes: T[],
  filtres: VueNationaleFiltres,
  tri: VueNationaleTri
): T[] => {
  const recherche = normalizeRecherche(filtres.recherche);
  return lignes
    .filter((ligne) => correspond(ligne, filtres, recherche))
    .sort(getComparateur(tri, filtres.referentiel ?? null));
};

export const listRegionsVueNationale = (
  lignes: VueNationalePcaetLigne[]
): string[] =>
  [
    ...new Set(lignes.flatMap((ligne) => (ligne.region ? [ligne.region] : []))),
  ].sort((a, b) => a.localeCompare(b, 'fr'));

export const listDepartementsVueNationale = (
  lignes: VueNationalePcaetLigne[],
  region: string | null
): string[] =>
  [
    ...new Set(
      lignes.flatMap((ligne) =>
        ligne.departement && (!region || ligne.region === region)
          ? [ligne.departement]
          : []
      )
    ),
  ].sort((a, b) => a.localeCompare(b, 'fr'));
