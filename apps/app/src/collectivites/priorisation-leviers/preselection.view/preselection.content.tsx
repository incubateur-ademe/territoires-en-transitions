import { RiBookmarkLine, RiCheckLine } from '@remixicon/react';
import { makeCollectivitePriorisationLevierUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import {
  PlanListItem,
  useListPlans,
} from '@/app/plans/plans/list-all-plans/data/use-list-plans';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import type { ActionDeReference, LevierId } from '@tet/domain/shared';
import {
  Button,
  EmptyCard,
  type EmptyCardAction,
  Icon,
  VisibleWhen,
} from '@tet/ui';
import { JSX } from 'react';
import { ActionDeReferenceCard } from '@/app/shared/actions-de-reference/action-de-reference.card';
import { toActionDeReferenceInterestControl } from '@/app/shared/actions-de-reference/to-action-de-reference-interest-control';
import { LevierCardInfo } from '../levier-card-info';
import { useLeviersPlaces } from '../priorisation-leviers.view/data/use-leviers-places';
import { useLeviersPriorisation } from '../priorisation-leviers.view/data/use-leviers-priorisation';
import {
  PreselectionFilters,
  usePreselectionFiltering,
} from '../preselection.filters';
import { ActionAddedToPlan, Preselection } from '../use-preselection';
import { AddToPlanSplitButton } from './add-to-plan.split-button';
import {
  ActionsDeReferencePlanAdditions,
  useActionsDeReferencePlanAdditions,
} from './data/use-actions-de-reference-plan-additions';

type PreselectionContentProps = {
  preselection: Preselection;
};

type PreselectedActionCardProps = {
  readonly action: ActionDeReference;
  readonly plans: PlanListItem[];
  readonly preselection: Preselection;
  readonly planAdditions: ActionsDeReferencePlanAdditions;
};

type PlanActionsProps = {
  readonly action: ActionDeReference;
  readonly plans: PlanListItem[];
  readonly addedToPlan: ActionAddedToPlan | undefined;
  readonly planAdditions: ActionsDeReferencePlanAdditions;
};

const PlanActions = ({
  action,
  plans,
  addedToPlan,
  planAdditions,
}: PlanActionsProps): JSX.Element | null => {
  if (addedToPlan) {
    return (
      <AddedToPlanFooter
        addedToPlan={addedToPlan}
        onUndo={() => planAdditions.undo(action.id)}
      />
    );
  }
  const [firstPlan] = plans;
  if (firstPlan === undefined) {
    return null;
  }
  return (
    <AddToPlanSplitButton
      firstPlan={firstPlan}
      isAdding={planAdditions.isAdding(action.id)}
      plans={plans}
      onAddToPlan={(target) => planAdditions.add({ action, ...target })}
    />
  );
};

type AddedToPlanFooterProps = {
  addedToPlan: ActionAddedToPlan;
  onUndo: () => void;
};

const toMostImportantLevierActions = ({
  collectiviteId,
  levierId,
}: {
  collectiviteId: number;
  levierId?: LevierId;
}): EmptyCardAction[] => {
  if (levierId === undefined) {
    return [];
  }
  return [
    {
      children: appLabels.afficherLevierLePlusImportant,
      href: makeCollectivitePriorisationLevierUrl({ collectiviteId, levierId }),
    },
  ];
};

const EmptyPreselection = (): JSX.Element => {
  const { collectiviteId } = useCurrentCollectivite();
  const leviersQuery = useLeviersPriorisation();
  const { levierToPrioritizeId } = useLeviersPlaces(leviersQuery);
  return (
    <EmptyCard
      picto={() => (
        <Icon
          icon={<RiBookmarkLine />}
          size="2xl"
          className="h-16 w-16 text-6xl leading-none text-grey-5"
          aria-hidden
        />
      )}
      title={appLabels.preselectionVide}
      description={appLabels.preselectionVideDescription}
      size="xs"
      actions={toMostImportantLevierActions({
        collectiviteId,
        levierId: levierToPrioritizeId,
      })}
    />
  );
};

const AddedToPlanFooter = ({
  addedToPlan,
  onUndo,
}: AddedToPlanFooterProps): JSX.Element => (
  <>
    <span className="flex items-center gap-1 text-sm font-bold text-success-1">
      <Icon icon={<RiCheckLine />} size="sm" aria-hidden />
      {appLabels.ajouteAuPlan(addedToPlan.planNom)}
    </span>
    <Button size="xs" variant="underlined" onClick={onUndo}>
      {appLabels.annulerAjoutAuPlan}
    </Button>
  </>
);

const PreselectedActionCard = ({
  action,
  plans,
  preselection,
  planAdditions,
}: PreselectedActionCardProps): JSX.Element => {
  const addedToPlan = preselection.addedToPlanOf(action.id);
  return (
    <ActionDeReferenceCard
      action={action}
      updateAccess={{ status: 'forbidden' }}
      interest={toActionDeReferenceInterestControl(
        action,
        'preselectionnee',
        preselection
      )}
      actions={
        <PlanActions
          action={action}
          plans={plans}
          addedToPlan={addedToPlan}
          planAdditions={planAdditions}
        />
      }
    />
  );
};

const PreselectionList = ({
  preselection,
}: PreselectionContentProps): JSX.Element => {
  const planAdditions = useActionsDeReferencePlanAdditions(preselection);
  const filtering = usePreselectionFiltering(preselection.actions);
  const { collectiviteId, hasCollectivitePermission } =
    useCurrentCollectivite();
  const { plans } = useListPlans(collectiviteId, {
    sort: { field: 'nom', direction: 'asc' },
  });
  const canAddToPlan = hasCollectivitePermission('plans.fiches.create');
  const addablePlans = canAddToPlan ? plans : [];
  const hasNoMatch = filtering.filteredActions.length === 0;
  return (
    <div className="flex flex-col gap-4">
      <PreselectionFilters
        actions={preselection.actions}
        filtering={filtering}
      />
      <VisibleWhen condition={hasNoMatch}>
        <LevierCardInfo>{appLabels.actionsDeReferenceAucune}</LevierCardInfo>
      </VisibleWhen>
      <ul
        role="list"
        className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3"
      >
        {filtering.filteredActions.map((action) => (
          <li key={action.id} className="p-0">
            <PreselectedActionCard
              action={action}
              plans={addablePlans}
              preselection={preselection}
              planAdditions={planAdditions}
            />
          </li>
        ))}
      </ul>
      <LevierCardInfo>{appLabels.actionAjouteeAuPlanInfo}</LevierCardInfo>
    </div>
  );
};

export const PreselectionContent = ({
  preselection,
}: PreselectionContentProps): JSX.Element => {
  const isPreselectionEmpty = preselection.actions.length === 0;
  return isPreselectionEmpty ? (
    <EmptyPreselection />
  ) : (
    <PreselectionList preselection={preselection} />
  );
};
