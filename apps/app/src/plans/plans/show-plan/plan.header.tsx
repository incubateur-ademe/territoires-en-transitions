'use client';

import { useFichesCountBy } from '@/app/plans/fiches/data/use-fiches-count-by';
import { PageHeader } from '@tet/ui';
import { usePlanAxesContext } from './plan-arborescence.view/plan-axes.context';
import { PlanMenuButton } from './plan-menu.button';
import { PlanMetadata } from './plan-metadata';
import { PlanStatus } from './plan-status.chart';

export const PlanHeader = () => {
  const { plan, rootAxe, isReadOnly, updatePlan } = usePlanAxesContext();
  const { id, collectiviteId } = plan;
  const { data: counts, isLoading } = useFichesCountBy('statut', {
    planActionIds: [id],
  });

  return (
    <PageHeader>
      <PageHeader.EditableTitle
        isReadonly={isReadOnly}
        title={rootAxe.nom}
        onUpdate={(value) => {
          updatePlan({ id, collectiviteId, nom: value });
        }}
      />
      <PageHeader.Actions>
        <PlanMenuButton />
      </PageHeader.Actions>
      <PageHeader.Metadata>
        <PlanMetadata
          plan={plan}
          actionsCount={counts?.total}
          sousActionsCount={counts?.sousActionsCount}
          isReadOnly={isReadOnly}
          updatePlan={updatePlan}
        />
        <PlanStatus counts={counts} isLoading={isLoading} />
      </PageHeader.Metadata>
    </PageHeader>
  );
};
