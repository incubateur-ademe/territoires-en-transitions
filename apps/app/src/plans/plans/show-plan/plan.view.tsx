'use client';

import { RiArrowDownLine, RiArrowUpLine } from '@remixicon/react';
import { DemarcheBanner } from '@/app/demarches/components/banner';
import { useDemarcheLinkedToPlan } from '@/app/demarches/pcaet/use-demarche-linked-to-plan';
import { useListPlanSecteursCounts } from '@/app/plans/plans/secteurs-counts/data/use-list-plan-secteurs-counts';
import { PlanSecteursPanelController } from '@/app/plans/plans/secteurs-counts/plan-secteurs-panel.controller';
import { appLabels } from '@/app/labels/catalog';
import { useCreateFicheResume } from '@/app/plans/fiches/data/use-create-fiche-resume';
import { EmptyPlanView } from '@/app/plans/plans/show-plan/empty-plan.view';
import {
  PlanAxesProvider,
  usePlanAxesContext,
} from '@/app/plans/plans/show-plan/plan-arborescence.view/plan-axes.context';
import ScrollTopButton from '@/app/ui/buttons/ScrollTopButton';
import { useUser } from '@tet/api/users';
import {
  countPlanSecteursARenseigner,
  isPlanNavigable,
  isPlanPendingVerification,
  Plan,
  PlanStatusEnum,
} from '@tet/domain/plans';
import { Alert, Button, Spacer, VisibleWhen } from '@tet/ui';
import { ContentPanelWithHeader } from './content-panel-with-header';
import { useCreateAxe } from './data/use-create-axe';
import { useGetPlan } from './data/use-get-plan';
import { ResumeAiImportButton } from '@/app/plans/plans/import-plan/resume-ai-import.button';
import { AwaitingAnswerPlanAlert } from '@/app/plans/plans/import-plan/awaiting-answer-plan.alert';
import {
  ImportedPlanBanner,
  SecteursManquantsBanner,
} from './imported-plan.banner';
import { FilteredResults } from './filters/filtered-results';
import { FiltersMenuButton } from './filters/filters.button-menu';
import {
  addAxeButtonProps,
  createFicheResumeButtonProps,
} from './plan-actions.button-props';
import { PlanOptionsButton } from './plan-arborescence.view/plan-options.button';
import { PlanTree } from './plan-arborescence.view/plan-tree';
import { PlanHeader } from './plan.header';
import { PlanTab, PlanTabs } from './plan.tabs';
import { getPlanAxes } from '@/app/plans/plans/components/filter-options';
import { SuiviPlanView } from '@/app/plans/plans/suivi-plan/suivi-plan.view';
import { useIsPlanSuiviEnabled } from '@/app/plans/plans/suivi-plan/use-is-plan-suivi-enabled';

type Props = {
  plan: Plan;
  tab: PlanTab;
};

export const PlanView = ({ plan: initialPlanData, tab }: Props) => {
  const plan = useGetPlan(initialPlanData.id, {
    initialData: initialPlanData,
  });
  const rootAxe = plan?.axes.find((axe) => axe.parent === null);

  if (!plan || !rootAxe) {
    return <div>{appLabels.planNonTrouve}</div>;
  }

  if (!isPlanNavigable(plan)) {
    const isFailed = plan.status === PlanStatusEnum.FAILED;
    const importAlert = (
      <Alert
        className="m-6"
        state={isFailed ? 'error' : 'info'}
        title={
          isFailed
            ? appLabels.importPlanIaEchecCourt
            : appLabels.importPlanIaEnCoursCourt
        }
        description={
          isFailed
            ? appLabels.importPlanIaEchecDescription
            : appLabels.importPlanIaEnCoursDescription
        }
      />
    );
    return (
      <div role="status">
        {isFailed ? (
          importAlert
        ) : (
          <AwaitingAnswerPlanAlert planId={plan.id} fallback={importAlert} />
        )}
        {isFailed ? (
          <div className="mx-6">
            <ResumeAiImportButton planId={plan.id} />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <PlanAxesProvider
      plan={plan}
      rootAxe={rootAxe}
      indicateurCardOptions={{
        excludedSources: plan.indicateurSource
          ? [plan.indicateurSource.sourceId]
          : undefined,
      }}
    >
      <PlanViewContent tab={tab} />
    </PlanAxesProvider>
  );
};

const PlanViewContent = ({ tab }: { tab: PlanTab }) => {
  const { collectivite, plan } = usePlanAxesContext();
  const isSuiviEnabled = useIsPlanSuiviEnabled();

  const canMutatePlans = collectivite.hasCollectivitePermission('plans.mutate');
  const { linkedDemarche, isLoading: isLinkedDemarcheLoading } =
    useDemarcheLinkedToPlan({
      planId: plan.id,
      canMutatePlans,
    });
  const isPlanAVerifier = isPlanPendingVerification(plan);
  const isImportedPlanBannerVisible = canMutatePlans && isPlanAVerifier;

  const {
    isEnabled: isSecteursEnabled,
    isLoading: isSecteursCountsLoading,
    countsByPlanId,
  } = useListPlanSecteursCounts(collectivite.collectiviteId, [plan.id]);
  const secteursCounts = countsByPlanId.get(plan.id);
  const secteursARenseigner = secteursCounts
    ? countPlanSecteursARenseigner(secteursCounts)
    : 0;
  // Seul un plan transmis avec la démarche doit avoir tous ses secteurs :
  // c'est une condition du dépôt pour avis. Ailleurs, on ne les réclame pas.
  const isSecteursManquantsBannerVisible =
    canMutatePlans &&
    !isImportedPlanBannerVisible &&
    linkedDemarche !== undefined &&
    secteursARenseigner > 0;

  return (
    <div className="w-full">
      <PlanSecteursPanelController
        collectiviteId={collectivite.collectiviteId}
        planId={plan.id}
        isPlanAVerifier={isPlanAVerifier}
      />
      <VisibleWhen condition={linkedDemarche !== undefined}>
        <div className="mb-6">
          <DemarcheBanner collectiviteId={collectivite.collectiviteId} />
        </div>
      </VisibleWhen>
      <VisibleWhen condition={isImportedPlanBannerVisible}>
        <div className="mb-6">
          <ImportedPlanBanner
            planId={plan.id}
            isSecteursConcerne={
              isSecteursEnabled &&
              secteursCounts !== undefined &&
              linkedDemarche !== undefined
            }
            secteursARenseigner={secteursARenseigner}
            isVerificationReady={
              !isLinkedDemarcheLoading && !isSecteursCountsLoading
            }
            demarcheUrl={linkedDemarche?.planActionsUrl}
          />
        </div>
      </VisibleWhen>
      <VisibleWhen condition={isSecteursManquantsBannerVisible}>
        <div className="mb-6">
          <SecteursManquantsBanner secteursARenseigner={secteursARenseigner} />
        </div>
      </VisibleWhen>
      <PlanHeader />
      {isSuiviEnabled ? (
        <PlanTabs
          collectiviteId={collectivite.collectiviteId}
          planId={plan.id}
          activeTab={tab}
        >
          {tab === 'pilotage' ? (
            <PlanPilotage />
          ) : (
            <SuiviPlanView
              collectiviteId={collectivite.collectiviteId}
              planId={plan.id}
              dateDebutPlan={plan.dateDebut ?? plan.createdAt}
              axes={getPlanAxes(plan)}
            />
          )}
        </PlanTabs>
      ) : (
        <PlanPilotage />
      )}
    </div>
  );
};

const PlanPilotage = () => {
  const {
    collectivite,
    isReadOnly,
    areAllClosed,
    toggleAll,
    isActionsVisible,
    plan,
    rootAxe,
    axeHasFiches,
    hasAxesToExpand,
    isPlanEmpty,
    isFiltered,
  } = usePlanAxesContext();

  const { mutate: addAxe } = useCreateAxe({
    collectiviteId: collectivite.collectiviteId,
    parentAxe: { id: plan.id, depth: 0 },
    planId: plan.id,
  });

  const { mutate: createFiche } = useCreateFicheResume({
    collectiviteId: collectivite.collectiviteId,
    axeId: plan.id,
    planId: plan.id,
  });

  const user = useUser();

  return (
    <>
      <VisibleWhen condition={isPlanEmpty}>
        <div className="h-[50vh]">
          <EmptyPlanView currentCollectivite={collectivite} plan={rootAxe} />
        </div>
      </VisibleWhen>
      <VisibleWhen condition={!isPlanEmpty}>
        <ContentPanelWithHeader
          headerActionButtonsLeft={
            <>
              <PlanOptionsButton />
              <VisibleWhen condition={hasAxesToExpand && !isFiltered}>
                <Button
                  size="sm"
                  variant="outlined"
                  icon={areAllClosed ? <RiArrowDownLine /> : <RiArrowUpLine />}
                  iconPosition="right"
                  onClick={toggleAll}
                  dataTest="ToggleAllAxes"
                >
                  {areAllClosed
                    ? appLabels.deplierTousLesAxes
                    : appLabels.replierTousLesAxes}
                </Button>
              </VisibleWhen>
            </>
          }
          headerActionButtonsRight={
            <div className="flex gap-6">
              <VisibleWhen
                condition={
                  !isReadOnly &&
                  isActionsVisible &&
                  collectivite.hasCollectivitePermission('plans.mutate')
                }
              >
                <div className="flex items-center gap-6">
                  {!isFiltered && (
                    <Button {...addAxeButtonProps} onClick={() => addAxe()} />
                  )}

                  <Button
                    {...createFicheResumeButtonProps}
                    onClick={() => createFiche()}
                  />
                </div>
              </VisibleWhen>
              <VisibleWhen condition={axeHasFiches}>
                <FiltersMenuButton />
              </VisibleWhen>
            </div>
          }
        >
          <VisibleWhen condition={!isFiltered}>
            <PlanTree
              plan={rootAxe}
              axes={plan.axes}
              collectivite={collectivite}
            />
          </VisibleWhen>
          <VisibleWhen condition={isFiltered}>
            <FilteredResults
              planId={plan.id}
              collectivite={collectivite}
              currentUserId={user.id}
            />
          </VisibleWhen>
        </ContentPanelWithHeader>
        <Spacer height={2} />
        <ScrollTopButton />
      </VisibleWhen>
    </>
  );
};
