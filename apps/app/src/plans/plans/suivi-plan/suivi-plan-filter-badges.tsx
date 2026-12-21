import { getPersonneStringId } from '@/app/collectivites/tags/personnes.utils';
import { usePersonneListe } from '@/app/collectivites/tags/use-list-personnes';
import { useListServices } from '@/app/collectivites/tags/use-list-services';
import { appLabels } from '@/app/labels/catalog';
import { getAxeLabel } from '@/app/plans/plans/components/filter-options';
import {
  PlanFilterKey,
  planFilterLabels,
} from '@/app/plans/plans/show-plan/filters/plan-filters.fields';
import { useGetThematiqueOptions } from '@/app/shared/thematiques/use-get-thematique-and-sous-thematique-options';
import { PlanNode, SecteurReglementaire } from '@tet/domain/plans';
import { BadgeFilters, FilterValueWithLabel } from '@tet/ui';
import { useSuiviPlanBlocFilters } from './use-suivi-plan-bloc-filters';

type BadgeKey =
  | PlanFilterKey
  | 'thematiqueIds'
  | 'secteursReglementaires'
  | 'axeIds'
  | 'servicePiloteIds';

/** Une catégorie propre à un bloc, hors des filtres partagés (recherche…) */
export type SuiviPlanExtraBadgeCategory = {
  key: string;
  title: string;
  options: FilterValueWithLabel[];
  onChange: (values: string[]) => void;
};

export const SuiviPlanFilterBadges = ({
  filters,
  axes = [],
  extraCategories = [],
}: {
  filters: ReturnType<typeof useSuiviPlanBlocFilters>;
  axes?: PlanNode[];
  extraCategories?: SuiviPlanExtraBadgeCategory[];
}) => {
  const { data: personnes } = usePersonneListe();
  const { thematiqueListe } = useGetThematiqueOptions();
  const { data: services } = useListServices();

  const getPersonneLabel = (value: string) =>
    personnes?.find((personne) => getPersonneStringId(personne) === value)
      ?.nom ?? value;

  const optionsByKey: Partial<Record<BadgeKey, FilterValueWithLabel[]>> = {
    axeIds: filters.axeIds.map((id) => ({
      value: String(id),
      label: getAxeLabel(axes, id),
    })),
    servicePiloteIds: filters.servicePiloteIds.map((id) => ({
      value: String(id),
      label: services?.find((service) => service.id === id)?.nom ?? String(id),
    })),
    thematiqueIds: filters.thematiqueIds.map((id) => ({
      value: String(id),
      label:
        thematiqueListe.find((thematique) => thematique.id === id)?.nom ??
        String(id),
    })),
    secteursReglementaires: filters.secteursReglementaires.map((secteur) => ({
      value: secteur,
      label: appLabels.ficheSecteurReglementaireLabels[secteur],
    })),
    ...Object.fromEntries(
      (Object.keys(planFilterLabels) as PlanFilterKey[]).map((key) => [
        key,
        (filters.formFilters[key] ?? []).map((value) => ({
          value,
          label:
            key === 'pilotes' || key === 'referents'
              ? getPersonneLabel(value)
              : value,
        })),
      ])
    ),
  };

  const extras = extraCategories.filter(({ options }) => options.length > 0);
  const findExtra = (key: string) =>
    extras.find((category) => category.key === key);

  const filterCategories = [
    ...extras.map(({ key, title, options }) => ({
      key,
      title,
      selectedFilters: options,
    })),
    ...(Object.keys(optionsByKey) as BadgeKey[])
      .filter((key) => (optionsByKey[key]?.length ?? 0) > 0)
      .map((key) => ({
        key,
        title:
          key === 'thematiqueIds'
            ? appLabels.suiviPlanThematiques
            : key === 'secteursReglementaires'
            ? appLabels.filtreSecteursReglementaires
            : key === 'axeIds'
            ? appLabels.suiviPlanAxe
            : key === 'servicePiloteIds'
            ? appLabels.directionOuServicePilote()
            : planFilterLabels[key],
        selectedFilters: optionsByKey[key] ?? [],
      })),
  ];

  if (filterCategories.length === 0) {
    return null;
  }

  const setValues = (key: string, values: string[]) => {
    const extra = findExtra(key);
    if (extra) {
      extra.onChange(values);
    } else if (key === 'thematiqueIds') {
      filters.setThematiqueIds(values.map(Number));
    } else if (key === 'secteursReglementaires') {
      filters.setSecteursReglementaires(values as SecteurReglementaire[]);
    } else if (key === 'axeIds') {
      filters.setAxeIds(values.map(Number));
    } else if (key === 'servicePiloteIds') {
      filters.setServicePiloteIds(values.map(Number));
    } else {
      filters.setFormFilters({
        ...filters.formFilters,
        [key as PlanFilterKey]: values,
      });
    }
  };

  const toKeys = (key: string | string[]) => (Array.isArray(key) ? key : [key]);

  const optionsOf = (key: string) =>
    findExtra(key)?.options ?? optionsByKey[key as BadgeKey] ?? [];

  return (
    <BadgeFilters<string>
      filterCategories={filterCategories}
      onDeleteFilterValue={({ categoryKey, valueToDelete }) =>
        toKeys(categoryKey).forEach((key) => {
          setValues(
            key,
            optionsOf(key)
              .map(({ value }) => value)
              .filter((value) => value !== valueToDelete)
          );
        })
      }
      onDeleteFilterCategory={(categoryKey) =>
        toKeys(categoryKey).forEach((key) => setValues(key, []))
      }
      onClearAllFilters={() => {
        filters.resetFilters();
        extras.forEach(({ onChange }) => onChange([]));
      }}
    />
  );
};
