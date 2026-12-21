import { appLabels } from '@/app/labels/catalog';
import { generateTitle } from '@/app/utils/generate-title';
import {
  PlanNode,
  SecteurReglementaire,
  secteurReglementaireEnumValues,
} from '@tet/domain/plans';
import { Option, SelectOption } from '@tet/ui';

export type PlanWithAxes = {
  id: number;
  nom: string | null;
  axes: PlanNode[];
};

/** Axes du plan, sans sa racine */
export const getPlanAxes = (plan: PlanWithAxes): PlanNode[] =>
  plan.axes.filter((axe) => axe.id !== plan.id);

/** Espace insécable : une espace ordinaire serait réduite à l'affichage */
const NBSP = '\u00A0';

/** Nom de l'axe, « Sans titre » s'il n'en a pas ; l'id s'il est inconnu */
export const getAxeLabel = (axes: PlanNode[], axeId: number): string => {
  const axe = axes.find((a) => a.id === axeId);
  return axe ? axe.nom || appLabels.sansTitre : String(axeId);
};

/** Axes indentés selon leur profondeur */
export const toAxeOptions = (axes: PlanNode[]): Option[] =>
  axes.map((axe) => ({
    value: axe.id,
    label: `${NBSP.repeat((axe.depth - 1) * 4)}${
      axe.nom || appLabels.sansTitre
    }`,
  }));

/** Un seul plan : liste à plat ; plusieurs : une section par plan */
export const toAxesFilterOptions = (plans: PlanWithAxes[]): SelectOption[] =>
  plans.length === 1
    ? toAxeOptions(getPlanAxes(plans[0]))
    : plans
        .map((plan) => ({
          title: generateTitle(plan.nom),
          options: toAxeOptions(getPlanAxes(plan)),
        }))
        .filter((section) => section.options.length > 0);

export const SECTEUR_OPTIONS = secteurReglementaireEnumValues.map(
  (secteur) => ({
    value: secteur,
    label: appLabels.ficheSecteurReglementaireLabels[secteur],
  })
);

/** Secteurs valides parmi les valeurs, dans l'ordre de l'énumération */
export const toSecteursOrdonnes = (values: unknown[] | undefined) =>
  secteurReglementaireEnumValues.filter((secteur) => values?.includes(secteur));

/**
 * Le filtre secteurs s'affiche si l'un des plans est concerné par les
 * secteurs. Un secteur déjà choisi le garde visible, sinon il filtrerait sans
 * être affiché.
 */
export const isSecteursFilterVisible = ({
  selected,
  planIds,
  countsByPlanId,
}: {
  selected: SecteurReglementaire[] | undefined;
  planIds: number[];
  countsByPlanId: ReadonlyMap<number, unknown>;
}) => !!selected?.length || planIds.some((id) => countsByPlanId.has(id));
