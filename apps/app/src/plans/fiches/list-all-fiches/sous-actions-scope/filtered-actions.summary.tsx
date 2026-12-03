import { appLabels } from '@/app/labels/catalog';
import type { SousActionsMatches } from '@/app/plans/fiches/list-all-fiches/data/use-count-sous-actions-matches';
import { cn } from '@tet/ui';

type Props = {
  /** Nombre d'actions listées */
  actionsCount: number;
  /** Les sous-actions sont incluses dans les filtres */
  withSousActionsMatches: boolean;
  sousActionsMatches?: SousActionsMatches;
  className?: string;
};

/**
 * « N actions », suivi de « · K sous-actions correspondantes » seulement si les
 * sous-actions sont incluses.
 */
export const FilteredActionsSummary = ({
  actionsCount,
  withSousActionsMatches,
  sousActionsMatches,
  className,
}: Props) => (
  <p className={cn("mb-0 text-sm text-grey-7", className)}>
    {appLabels.action({ count: actionsCount })}
    {withSousActionsMatches && !!sousActionsMatches?.sousActionsCount && (
      <span data-test="plans.fiches.filtres.resume-sous-actions">
        {' · '}
        {appLabels.filtresSousActionsCorrespondantes({
          count: sousActionsMatches.sousActionsCount,
        })}
      </span>
    )}
  </p>
);
