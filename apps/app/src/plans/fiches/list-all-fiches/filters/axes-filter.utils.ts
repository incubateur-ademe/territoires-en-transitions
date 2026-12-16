import {
  getPlanAxes,
  PlanWithAxes,
} from '@/app/plans/plans/components/filter-options';
import { omit } from 'es-toolkit';

/** Plans dont les axes sont proposés : les plans choisis, ou tous à défaut */
export const getPlansForAxesFilter = (
  plans: PlanWithAxes[],
  planActionIds: number[] | undefined
): PlanWithAxes[] =>
  planActionIds?.length
    ? plans.filter((plan) => planActionIds.includes(plan.id))
    : plans;

/**
 * Retire les axes des plans qui ne sont plus choisis : combinés en ET avec le
 * filtre sur les plans, ils videraient la liste sans raison visible.
 */
export const pruneAxesOfPlans = (
  axesId: number[] | undefined,
  plans: PlanWithAxes[]
): number[] => {
  const axeIdsOfPlans = new Set(
    plans.flatMap((plan) => getPlanAxes(plan).map((axe) => axe.id))
  );
  return (axesId ?? []).filter((axeId) => axeIdsOfPlans.has(axeId));
};

/**
 * Retire des filtres les axes des plans qui n'y sont plus, quel que soit le
 * chemin du changement (formulaire, badge, catégorie retirée). Sans plans
 * chargés, les filtres sont rendus tels quels : on ne sait pas encore à quel
 * plan appartient chaque axe.
 */
export const pruneAxesOfUnselectedPlans = <
  T extends { planActionIds?: number[]; axesId?: number[] }
>(
  filters: T,
  plans: PlanWithAxes[]
): T => {
  if (!filters.axesId?.length || plans.length === 0) {
    return filters;
  }
  const axesId = pruneAxesOfPlans(
    filters.axesId,
    getPlansForAxesFilter(plans, filters.planActionIds)
  );
  if (axesId.length === filters.axesId.length) {
    return filters;
  }
  return axesId.length
    ? { ...filters, axesId }
    : (omit(filters, ['axesId']) as T);
};
