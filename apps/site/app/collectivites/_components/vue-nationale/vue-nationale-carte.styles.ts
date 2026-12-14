import {
  getCategorieCarte,
  getNiveauLabel,
  VueNationaleModeEnum,
  type CategorieCarte,
  type ReferentielLabel,
  type VueNationaleMode,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';

export type StyleCategorie = {
  remplissage: string;
  contour: string;
  pointilles?: string;
};

export const STYLES_CATEGORIES: Record<CategorieCarte, StyleCategorie> = {
  adopte: { remplissage: '#404092', contour: '#2A2A62' },
  demarche_en_cours: { remplissage: '#F4C447', contour: '#8F5D00' },
  archive: { remplissage: '#A5A5F8', contour: '#5555C3' },
  obligee_sans_pcaet: {
    remplissage: '#FFFFFF',
    contour: '#404092',
    pointilles: '3 2',
  },
  non_obligee: { remplissage: '#EEEEEE', contour: '#BDBDBD' },
};

export const STYLES_NIVEAUX_LABEL: StyleCategorie[] = [
  { remplissage: '#EEEEEE', contour: '#BDBDBD' },
  { remplissage: '#C3C3FB', contour: '#404092' },
  { remplissage: '#A5A5F8', contour: '#404092' },
  { remplissage: '#8888F6', contour: '#404092' },
  { remplissage: '#5555C3', contour: '#404092' },
  { remplissage: '#404092', contour: '#2A2A62' },
];

export const STYLE_HORS_FILTRES = {
  remplissage: '#FFFFFF',
  contour: '#E6E6EE',
};

export const STYLE_ACTIVE: StyleCategorie = {
  remplissage: '#404092',
  contour: '#2A2A62',
};

export const STYLE_NON_ACTIVE: StyleCategorie = {
  remplissage: '#EEEEEE',
  contour: '#BDBDBD',
};

export const getStyleHorsFiltres = (mode: VueNationaleMode): StyleCategorie =>
  mode === VueNationaleModeEnum.ACTIVES ? STYLE_NON_ACTIVE : STYLE_HORS_FILTRES;

export const COULEUR_SELECTION = '#161616';

export const COULEUR_FOND_CARTE = '#F0F0FE';

export const STYLE_CONTOUR_SUPRA = {
  couleur: '#00A3A6',
  halo: '#FFFFFF',
  pointilles: '6 3',
};

export const getStyleLigne = (
  ligne: VueNationalePcaetLigne,
  mode: VueNationaleMode,
  referentiel: ReferentielLabel | null
): StyleCategorie => {
  if (mode === VueNationaleModeEnum.ACTIVES) return STYLE_ACTIVE;
  return mode === VueNationaleModeEnum.LABELS
    ? STYLES_NIVEAUX_LABEL[getNiveauLabel(ligne.labels, referentiel)]
    : STYLES_CATEGORIES[getCategorieCarte(ligne)];
};
