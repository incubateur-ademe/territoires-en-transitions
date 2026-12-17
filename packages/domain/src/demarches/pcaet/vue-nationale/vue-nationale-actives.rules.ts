import type { CollectiviteNatureType } from '../../../collectivites/collectivite-banatic-type.enum';
import {
  collectiviteTypeEnum,
  type CollectiviteType,
} from '../../../collectivites/collectivite-type.enum';
import type { VueNationaleEmprise } from './vue-nationale-carte.rules';
import {
  normalizeRecherche,
  VueNationaleTriEnum,
  type VueNationaleTri,
} from './vue-nationale-pcaet.rules';

export const TYPE_ACTIVE_AUTRE = 'autre';

export const typeCollectiviteActiveValues = [
  collectiviteTypeEnum.REGION,
  collectiviteTypeEnum.DEPARTEMENT,
  'METRO',
  'CU',
  'CA',
  'CC',
  'EPT',
  collectiviteTypeEnum.COMMUNE,
  'PETR',
  'POLEM',
  'SMF',
  'SMO',
  'SIVU',
  'SIVOM',
  TYPE_ACTIVE_AUTRE,
] as const satisfies readonly (
  | CollectiviteNatureType
  | CollectiviteType
  | typeof TYPE_ACTIVE_AUTRE
)[];

export type TypeCollectiviteActive =
  (typeof typeCollectiviteActiveValues)[number];

export const typeCollectiviteActiveLabels: Partial<
  Record<TypeCollectiviteActive, string>
> = {
  region: 'Région',
  departement: 'Département',
  commune: 'Commune',
  autre: 'Autre',
};

export const typesCollectiviteActive: readonly CollectiviteType[] = [
  collectiviteTypeEnum.REGION,
  collectiviteTypeEnum.DEPARTEMENT,
  collectiviteTypeEnum.EPCI,
  collectiviteTypeEnum.COMMUNE,
];

export const typesAvecContourDeSelection: readonly TypeCollectiviteActive[] = [
  collectiviteTypeEnum.REGION,
  collectiviteTypeEnum.DEPARTEMENT,
  collectiviteTypeEnum.COMMUNE,
];

export type VueNationaleActiveLigne = {
  code: string;
  nom: string;
  type: TypeCollectiviteActive;
  region: string | null;
  departement: string | null;
  population: number | null;
  emprise: VueNationaleEmprise | null;
};

export type VueNationaleFiltresActives = {
  recherche: string;
  type: TypeCollectiviteActive | null;
  region: string | null;
  departement: string | null;
};

export const getTypeCollectiviteActive = ({
  type,
  natureInsee,
}: {
  type: CollectiviteType;
  natureInsee: CollectiviteNatureType | null;
}): TypeCollectiviteActive => {
  if (
    type === collectiviteTypeEnum.REGION ||
    type === collectiviteTypeEnum.DEPARTEMENT ||
    type === collectiviteTypeEnum.COMMUNE
  ) {
    return type;
  }
  return natureInsee ?? TYPE_ACTIVE_AUTRE;
};

export const listTypesCollectiviteActive = (
  lignes: VueNationaleActiveLigne[]
): TypeCollectiviteActive[] => {
  const presents = new Set(lignes.map((ligne) => ligne.type));
  return typeCollectiviteActiveValues.filter((type) => presents.has(type));
};

const compareNom = (a: VueNationaleActiveLigne, b: VueNationaleActiveLigne) =>
  a.nom.localeCompare(b.nom, 'fr');

const comparePopulation = (
  a: VueNationaleActiveLigne,
  b: VueNationaleActiveLigne
) => (b.population ?? -1) - (a.population ?? -1) || compareNom(a, b);

export const filterAndSortActives = (
  lignes: VueNationaleActiveLigne[],
  filtres: VueNationaleFiltresActives,
  tri: VueNationaleTri
): VueNationaleActiveLigne[] => {
  const recherche = normalizeRecherche(filtres.recherche);
  return lignes
    .filter(
      (ligne) =>
        (!recherche || normalizeRecherche(ligne.nom).includes(recherche)) &&
        (!filtres.type || ligne.type === filtres.type) &&
        (!filtres.region || ligne.region === filtres.region) &&
        (!filtres.departement || ligne.departement === filtres.departement)
    )
    .sort(tri === VueNationaleTriEnum.NOM ? compareNom : comparePopulation);
};
