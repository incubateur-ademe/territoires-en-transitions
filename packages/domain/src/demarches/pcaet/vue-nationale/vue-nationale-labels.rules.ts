import { ReferentielIdEnum } from '../../../referentiels/referentiel-id.enum';
import type { Etoile } from '../../../referentiels/labellisations/labellisation-etoile.enum.schema';

export const referentielLabelValues = [
  ReferentielIdEnum.CAE,
  ReferentielIdEnum.ECI,
] as const;

export type ReferentielLabel = (typeof referentielLabelValues)[number];

export const referentielLabelLabels: Record<ReferentielLabel, string> = {
  cae: 'Climat Air Énergie',
  eci: 'Économie Circulaire',
};

export const ETOILES_MAX = 5;

export type VueNationaleLabel = {
  referentiel: ReferentielLabel;
  etoiles: Etoile;
};

export type VueNationaleLabellisation = {
  referentiel: string;
  etoiles: number;
  obtenueLe: string;
};

export const niveauLabelValues = ['1', '2', '3', '4', '5', 'sans'] as const;

export type NiveauLabel = (typeof niveauLabelValues)[number];

export const niveauLabelLabels: Record<NiveauLabel, string> = {
  '1': '1 étoile et plus',
  '2': '2 étoiles et plus',
  '3': '3 étoiles et plus',
  '4': '4 étoiles et plus',
  '5': '5 étoiles',
  sans: 'Sans label',
};

export type VueNationaleFiltresLabels = {
  referentiel?: ReferentielLabel | null;
  niveau?: NiveauLabel | null;
};

const estReferentielLabel = (
  referentiel: string
): referentiel is ReferentielLabel =>
  (referentielLabelValues as readonly string[]).includes(referentiel);

const estEtoile = (etoiles: number): etoiles is Etoile =>
  Number.isInteger(etoiles) && etoiles >= 1 && etoiles <= ETOILES_MAX;

export const getLabelsEnVigueur = (
  labellisations: VueNationaleLabellisation[]
): VueNationaleLabel[] => {
  const dernieres = new Map<ReferentielLabel, VueNationaleLabellisation>();
  for (const labellisation of labellisations) {
    const { referentiel } = labellisation;
    if (!estReferentielLabel(referentiel)) continue;
    const derniere = dernieres.get(referentiel);
    if (!derniere || labellisation.obtenueLe > derniere.obtenueLe) {
      dernieres.set(referentiel, labellisation);
    }
  }
  return referentielLabelValues.flatMap((referentiel) => {
    const etoiles = dernieres.get(referentiel)?.etoiles;
    return etoiles !== undefined && estEtoile(etoiles)
      ? [{ referentiel, etoiles }]
      : [];
  });
};

export const getNiveauLabel = (
  labels: VueNationaleLabel[],
  referentiel: ReferentielLabel | null = null
): number =>
  labels.reduce(
    (niveau, label) =>
      !referentiel || label.referentiel === referentiel
        ? Math.max(niveau, label.etoiles)
        : niveau,
    0
  );

export const correspondFiltresLabels = (
  labels: VueNationaleLabel[],
  { referentiel = null, niveau = null }: VueNationaleFiltresLabels
): boolean => {
  const niveauLabel = getNiveauLabel(labels, referentiel);
  if (niveau === 'sans') return niveauLabel === 0;
  if (niveau) return niveauLabel >= Number(niveau);
  return !referentiel || niveauLabel > 0;
};

const formatEtoiles = (etoiles: number) =>
  `${etoiles} étoile${etoiles > 1 ? 's' : ''} sur ${ETOILES_MAX}`;

export const getLibelleEtoiles = ({
  referentiel,
  etoiles,
}: VueNationaleLabel) =>
  `${referentielLabelLabels[referentiel]} : ${formatEtoiles(etoiles)}`;

export const getPhraseLabels = (labels: VueNationaleLabel[]): string =>
  labels.length > 0
    ? labels
        .map(
          ({ referentiel, etoiles }) =>
            `${referentielLabelLabels[referentiel]} ${etoiles}/${ETOILES_MAX}`
        )
        .join(' · ')
    : 'Pas encore labellisée.';
