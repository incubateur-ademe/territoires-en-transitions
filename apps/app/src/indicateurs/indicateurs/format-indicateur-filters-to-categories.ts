import { appLabels } from '@/app/labels/catalog';
import { getCategorieLabel } from '@/app/ui/dropdownLists/indicateur/utils';
import { ListIndicateursInputFilters } from '@tet/domain/indicateurs';
import { FilterCategory, FilterValueWithLabel } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';

export type IndicateurFilterCategoryKey = keyof ListIndicateursInputFilters;

type LookupLabels = {
  thematiqueIds?: (id: number) => string | undefined;
  planIds?: (id: number) => string | undefined;
  serviceIds?: (id: number) => string | undefined;
  piloteIds?: (id: string | number) => string | undefined;
};

/** Valeur transmise par le badge à la suppression, avec son libellé (la valeur à défaut) */
const toFilterValue = (
  value: string | number,
  label?: string
): FilterValueWithLabel => ({
  value: String(value),
  label: label ?? String(value),
});

export const formatIndicateurFiltersToCategories = (
  filters: ListIndicateursInputFilters,
  lookupLabels: LookupLabels = {}
): FilterCategory<IndicateurFilterCategoryKey>[] => {
  const categories: FilterCategory<IndicateurFilterCategoryKey>[] = [];

  const pilotes = [
    ...(filters.utilisateurPiloteIds ?? []),
    ...(filters.personnePiloteIds ?? []),
  ];

  if (pilotes.length) {
    categories.push({
      key: ['utilisateurPiloteIds', 'personnePiloteIds'],
      title: appLabels.personnePilote(),
      selectedFilters: pilotes.map((id) =>
        toFilterValue(id, lookupLabels.piloteIds?.(id))
      ),
    });
  }

  if (filters.categorieNoms?.length) {
    categories.push({
      key: 'categorieNoms',
      title: appLabels.indicateurModele,
      selectedFilters: filters.categorieNoms.map((nom) =>
        toFilterValue(nom, getCategorieLabel(nom))
      ),
    });
  }

  if (filters.estRempli !== undefined) {
    categories.push({
      key: 'estRempli',
      title: appLabels.indicateurCompleteParCollectivite,
      selectedFilters: [
        toFilterValue(
          String(filters.estRempli),
          filters.estRempli ? appLabels.complet : appLabels.incomplet
        ),
      ],
    });
  }

  if (filters.participationScore) {
    categories.push({
      key: 'participationScore',
      title: appLabels.indicateurParticipeAuScore,
      selectedFilters: [],
      onlyShowCategory: true,
    });
  }

  if (filters.estPerso) {
    categories.push({
      key: 'estPerso',
      title: appLabels.indicateursPersonnalises,
      selectedFilters: [],
      onlyShowCategory: true,
    });
  }

  if (filters.estConfidentiel) {
    categories.push({
      key: 'estConfidentiel',
      title: appLabels.indicateursPrives,
      selectedFilters: [],
      onlyShowCategory: true,
    });
  }

  if (filters.hasOpenData) {
    categories.push({
      key: 'hasOpenData',
      title: appLabels.donneesOpenData,
      selectedFilters: [],
      onlyShowCategory: true,
    });
  }

  if (filters.estFavori) {
    categories.push({
      key: 'estFavori',
      title: appLabels.favori,
      selectedFilters: [],
      onlyShowCategory: true,
    });
  }

  if (filters.text) {
    categories.push({
      key: 'text',
      title: appLabels.recherche,
      selectedFilters: [toFilterValue(filters.text)],
    });
  }

  if (filters.identifiantsReferentiel?.length) {
    categories.push({
      key: 'identifiantsReferentiel',
      title: capitalize(appLabels.referentiel()),
      selectedFilters: filters.identifiantsReferentiel.map((identifiant) =>
        toFilterValue(identifiant)
      ),
    });
  }

  if (filters.mesureId) {
    categories.push({
      key: 'mesureId',
      title: appLabels.mesure,
      selectedFilters: [toFilterValue(filters.mesureId)],
    });
  }

  if (filters.thematiqueIds?.length) {
    categories.push({
      key: 'thematiqueIds',
      title: appLabels.thematique(),
      selectedFilters: filters.thematiqueIds.map((id) =>
        toFilterValue(id, lookupLabels.thematiqueIds?.(id))
      ),
    });
  }

  if (filters.planIds?.length) {
    categories.push({
      key: 'planIds',
      title: appLabels.tableauPlan,
      selectedFilters: filters.planIds.map((id) =>
        toFilterValue(id, lookupLabels.planIds?.(id))
      ),
    });
  }

  if (filters.serviceIds?.length) {
    categories.push({
      key: 'serviceIds',
      title: appLabels.directionOuServicePilote(),
      selectedFilters: filters.serviceIds.map((id) =>
        toFilterValue(id, lookupLabels.serviceIds?.(id))
      ),
    });
  }

  return categories;
};
