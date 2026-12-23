'use client';

import { appLabels } from '@/app/labels/catalog';
import {
  MetadataItem,
  MetadataItemPersonne,
  MetadataItemProps,
  MetadataLine,
} from '@/app/ui/metadata-line';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { AggregatedBudget, Plan } from '@tet/domain/plans';
import { InlineEditWrapper, Select, Tooltip } from '@tet/ui';
import { capitalize, plural } from '@tet/ui/labels/plural';
import { countBy } from 'es-toolkit';
import FranceIcon from '../components/france-icon.svg';
import { planTypesToOptions } from '../plan-types-to-options';
import { useListPlanTypes } from '../use-list-plan-types';
import { usePlanCreationCapabilities } from '../use-plan-creation-capabilities';
import { useUpdatePlan } from './data/use-update-plan';
import { PlanCalendarInlineEditableField } from './plan-calendar.inline-editable-field';

type UpdatePlanFn = ReturnType<typeof useUpdatePlan>['mutate'];

type PlanMetadataProps = {
  plan: Plan;
  actionsCount?: number;
  sousActionsCount?: number;
  isReadOnly: boolean;
  updatePlan: UpdatePlanFn;
};

export const PlanMetadata = ({
  plan,
  actionsCount = new Set(plan.axes.flatMap((axe) => axe.fiches)).size,
  sousActionsCount = 0,
  isReadOnly,
  updatePlan,
}: PlanMetadataProps) => {
  const { data: planTypes } = useListPlanTypes();
  const { canCreateType } = usePlanCreationCapabilities();
  const planTypesOptions = planTypesToOptions(planTypes).map((section) => ({
    ...section,
    options: section.options.map((option) => ({
      ...option,
      disabled:
        option.value !== plan.type?.id && !canCreateType(Number(option.value)),
    })),
  }));
  const { hasCollectivitePermission } = useCurrentCollectivite();
  const canReadFichesRestreintes = hasCollectivitePermission(
    'plans.fiches.read_confidentiel'
  );
  const { id, collectiviteId } = plan;
  const axesCountByType = countBy(plan.axes, (axe) =>
    axe.depth === 0 ? 'root' : axe.depth > 1 ? 'sousAxe' : 'axe'
  );

  return (
    <div>
      <MetadataLine>
        <InlineEditWrapper
          disabled={isReadOnly}
          renderOnEdit={({ openState }) => (
            <Select
              dataTest="plans.type.edit"
              buttonClassName="max-w-80"
              inlineEdit
              options={planTypesOptions ?? []}
              values={plan.type?.id ?? undefined}
              onChange={(value) => {
                const typeId = value == null ? null : Number(value);
                if (typeId !== plan.type?.id && !canCreateType(typeId)) return;
                updatePlan({
                  id,
                  collectiviteId,
                  typeId,
                });
              }}
              openState={openState}
            />
          )}
        >
          <MetadataItem
            interactive={!isReadOnly}
            icon="folder-2-line"
            label={appLabels.type}
            value={plan.type?.type}
            dataTest="plan-header-type"
          />
        </InlineEditWrapper>
        {/** Calendrier — dates de début et fin éditables ensemble */}
        <PlanCalendarInlineEditableField />

        <MetadataItemPersonne
          dataTest="plan-header-pilote"
          icon="user-line"
          isReadOnly={isReadOnly}
          label={{
            one: appLabels.personnePilote(),
            many: appLabels.personnePilote({ plural: true }),
          }}
          personnes={plan.pilotes}
          onChange={(pilotes) => updatePlan({ id, collectiviteId, pilotes })}
        />
        <MetadataItemPersonne
          dataTest="plan-header-referent"
          icon={<FranceIcon />}
          isReadOnly={isReadOnly}
          label={{
            one: appLabels.personneElue(),
            many: appLabels.personneElue({ plural: true }),
          }}
          personnes={plan.referents}
          onChange={(referents) =>
            updatePlan({ id, collectiviteId, referents })
          }
        />
        <PlanBudgetItem
          dataTest="plan-header-investissement"
          icon="bank-line"
          label="Budget d'investissement"
          budget={plan.budget?.investissement?.HT.budgetReel}
          totalFiches={plan.totalFiches}
          canReadFichesRestreintes={canReadFichesRestreintes}
        />
        <PlanBudgetItem
          dataTest="plan-header-fonctionnement"
          hideSeparator
          icon="money-euro-circle-line"
          label="Budget de fonctionnement"
          budget={plan.budget?.fonctionnement?.HT.budgetReel}
          totalFiches={plan.totalFiches}
          canReadFichesRestreintes={canReadFichesRestreintes}
        />
      </MetadataLine>
      <MetadataLine className="text-grey-8">
        <MetadataItem
          dataTest="plan-header-axes"
          icon="git-commit-line"
          label={plural({ one: 'Axe', other: 'Axes' })({
            count: axesCountByType.axe || 0,
            withoutCount: true,
          })}
          value={axesCountByType.axe || 0}
        />
        <MetadataItem
          dataTest="plan-header-sous-axes"
          icon="git-merge-line"
          label={plural({ one: 'Sous-axe', other: 'Sous-axes' })({
            count: axesCountByType.sousAxe || 0,
            withoutCount: true,
          })}
          value={axesCountByType.sousAxe || 0}
        />
        <MetadataItem
          dataTest="plan-header-actions"
          hideSeparator={sousActionsCount === 0}
          icon="file-text-line"
          label={capitalize(
            appLabels.action({ count: actionsCount, withoutCount: true })
          )}
          value={actionsCount}
        />
        {sousActionsCount > 0 && (
          <MetadataItem
            dataTest="plans.header.sous-actions"
            hideSeparator
            icon="node-tree"
            label={capitalize(
              appLabels.sousAction({
                count: sousActionsCount,
                withoutCount: true,
              })
            )}
            value={sousActionsCount}
          />
        )}
      </MetadataLine>
    </div>
  );
};

type PlanBudgetItemProps = Pick<
  MetadataItemProps,
  'hideSeparator' | 'icon' | 'label' | 'dataTest'
> & {
  budget: AggregatedBudget | undefined;
  totalFiches: number | undefined;
  canReadFichesRestreintes: boolean;
};

const PlanBudgetItem = ({
  dataTest,
  hideSeparator,
  icon,
  label,
  budget,
  totalFiches,
  canReadFichesRestreintes,
}: PlanBudgetItemProps) => {
  const formattedBudget = budget && formatBudget(budget.total);

  return (
    <Tooltip
      className="whitespace-break-spaces"
      label={getBudgetTooltipLabel({
        budget,
        totalFiches,
        canReadFichesRestreintes,
      })}
    >
      <MetadataItem
        dataTest={dataTest}
        hideSeparator={hideSeparator}
        icon={icon}
        label={label}
        value={formattedBudget}
      />
    </Tooltip>
  );
};

function getBudgetTooltipLabel({
  budget,
  totalFiches,
  canReadFichesRestreintes,
}: Pick<
  PlanBudgetItemProps,
  'budget' | 'totalFiches' | 'canReadFichesRestreintes'
>): string {
  if (!budget?.total) {
    return canReadFichesRestreintes
      ? appLabels.planBudgetACompleterInfo
      : appLabels.planBudgetAucunVisibleInfo;
  }
  const calculArgs = { nbFiches: budget.nbFiches, totalFiches };
  if (canReadFichesRestreintes) {
    return appLabels.planBudgetCalculInfo(calculArgs);
  }
  return appLabels.planBudgetCalculSansFichesRestreintesInfo(calculArgs);
}

function formatBudget(budget?: number): string {
  return budget ? BUDGET_FORMATTER.format(budget) : '';
}

const BUDGET_FORMATTER = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  notation: 'standard',
});
