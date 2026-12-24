import { appLabels } from '@/app/labels/catalog';
import {
  makeCollectivitePlanImportsUrl,
  makeCollectivitePlansActionsListUrl,
} from '@/app/app/paths';
import { useDemarcheLinkedToPlan } from '@/app/demarches/pcaet/use-demarche-linked-to-plan';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { areEmailNotificationsEnabled } from '@tet/domain/collectivites';
import { useTRPC } from '@tet/api';
import { useQuery } from '@tanstack/react-query';
import {
  ButtonMenu,
  Event,
  Icon,
  MenuAction,
  MenuSeparator,
  useEventTracker,
} from '@tet/ui';
import { useState } from 'react';
import { ExportPlanFichesModal } from '@/app/plans/fiches/show-fiche/header/menu/actions/pdf-export/ExportModal/export-fa-modal';
import { GenerateReportPlanModal } from '../../reports/generate-plan-report-pptx/generate-report.modal';
import { useIsPendingReport } from '../../reports/generate-plan-report-pptx/use-is-pending-report';
import { DeletePlanOrAxeModal } from './actions/delete-axe-or-plan.modal';
import { DuplicatePlanModal } from './actions/duplicate-plan.modal';
import RestreindreFichesModal from './actions/update-fiche-visibility.modal';
import { useDuplicatePlan } from './data/use-duplicate-plan';
import { useExportPlanAction } from './data/use-export-plan';
import { usePlanAxesContext } from './plan-arborescence.view/plan-axes.context';
import { usePlanCreationCapabilities } from '../use-plan-creation-capabilities';
import { useAiImportAccess } from '../import-plan/data/use-ai-import-access';

type RestreindreFicheState = 'closed' | 'private' | 'public';

export const PlanMenuButton = () => {
  const tracker = useEventTracker();
  const { plan, axeHasFiches } = usePlanAxesContext();
  const { getDisabledReason } = usePlanCreationCapabilities();
  const duplicateDisabledReason = getDisabledReason(plan.type?.id);
  const { mutate: exportPlanAction, isPending } = useExportPlanAction(plan.id);
  const { mutateAsync: duplicatePlan, isPending: isDuplicating } =
    useDuplicatePlan(plan.id);
  const { hasCollectivitePermission, collectivitePreferences } =
    useCurrentCollectivite();
  const downloadInApp = !areEmailNotificationsEnabled(collectivitePreferences);
  const trpc = useTRPC();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { isAvailable: canReadImport } = useAiImportAccess();
  const { data: imports } = useQuery(
    trpc.plans.aiImport.listRecentAiImports.queryOptions(
      { collectiviteId: plan.collectiviteId, planId: plan.id, limit: 1 },
      { enabled: isMenuOpen && canReadImport, retry: false }
    )
  );
  const importJob = canReadImport
    ? imports?.items.find((item) => item.createdPlanId === plan.id)
    : undefined;

  const [restreindreFiche, setRestreindreFiche] =
    useState<RestreindreFicheState>('closed');
  const [isOpenDeletePlanModal, setIsOpenDeletePlanModal] = useState(false);
  const [isOpenDuplicateModal, setIsOpenDuplicateModal] = useState(false);
  const [isOpenExportPdfModal, setIsOpenExportPdfModal] = useState(false);

  const [isOpenGenerateReportModal, setIsOpenGenerateReportModal] =
    useState(false);
  const {
    isPending: isPendingGenerateReport,
    renderToast,
    startDownload,
  } = useIsPendingReport();

  const canMutatePlan = hasCollectivitePermission('plans.mutate');
  const canExportPlan = hasCollectivitePermission('plans.export');
  const { linkedDemarche } = useDemarcheLinkedToPlan({
    planId: plan.id,
    canMutatePlans: canMutatePlan,
  });
  const isRattacheAPcaet = linkedDemarche !== undefined;

  if (!canMutatePlan && !canExportPlan && !canReadImport) {
    return null;
  }

  const menuActions: MenuAction[] = [
    canMutatePlan
      ? {
          label: appLabels.rendreFichesPubliques,
          icon: 'lock-unlock-fill',
          onClick: () => {
            setRestreindreFiche('public');
          },
        }
      : null,
    canMutatePlan
      ? {
          label: appLabels.rendreFichesPrivees,
          icon: 'lock-fill',
          onClick: () => {
            setRestreindreFiche('private');
          },
        }
      : null,
    canMutatePlan ? MenuSeparator : null,
    canExportPlan
      ? {
          label: appLabels.telechargerPlanExcel,
          icon: 'file-excel-line',
          disabled: isPending,
          tooltip: isPending ? appLabels.exportEnCours : undefined,
          onClick: () => {
            exportPlanAction('xlsx');
          },
        }
      : null,
    canExportPlan
      ? {
          label: appLabels.telechargerPlanWord,
          icon: 'file-word-line',
          disabled: isPending,
          tooltip: isPending ? appLabels.exportEnCours : undefined,
          onClick: () => {
            exportPlanAction('docx');
          },
        }
      : null,
    canExportPlan
      ? {
          label: appLabels.telechargerPlanPdf,
          icon: 'file-pdf-line',
          onClick: () => {
            setIsOpenExportPdfModal(true);
          },
        }
      : null,
    canExportPlan
      ? {
          label: appLabels.genererRapportPowerpoint,
          icon: 'slideshow-line',
          disabled: isPendingGenerateReport,
          tooltip: isPendingGenerateReport
            ? appLabels.generationEnCours
            : undefined,
          onClick: () => {
            setIsOpenGenerateReportModal(true);
          },
        }
      : null,
    canExportPlan && importJob ? MenuSeparator : null,
    importJob
      ? {
          label: appLabels.importPlanIaDetails,
          onClick: () =>
            tracker(Event.plans.importIa.details, {
              origine: 'menu_plan',
              jobId: importJob.jobId,
              planId: plan.id,
              profile: importJob.profile,
              status: importJob.status,
            }),
          icon: 'file-text-line',
          href: makeCollectivitePlanImportsUrl({
            collectiviteId: plan.collectiviteId,
            importJobId: importJob.jobId,
          }),
        }
      : null,
    canMutatePlan && (canExportPlan || importJob) ? MenuSeparator : null,
    canMutatePlan
      ? {
          label: appLabels.dupliquerPlan,
          icon: 'file-copy-line',
          disabled: !!duplicateDisabledReason,
          tooltip: duplicateDisabledReason,
          onClick: () => {
            setIsOpenDuplicateModal(true);
          },
        }
      : null,
    canMutatePlan
      ? {
          label: appLabels.supprimerPlan,
          icon: 'delete-bin-6-line',
          variant: 'destructive',
          disabled: isPending || isRattacheAPcaet,
          tooltip: isRattacheAPcaet
            ? appLabels.supprimerPlanRattacheAPcaet
            : undefined,
          onClick: () => {
            setIsOpenDeletePlanModal(true);
          },
        }
      : null,
  ].filter(Boolean) as MenuAction[];

  return (
    <>
      {(isPending || (downloadInApp && isPendingGenerateReport)) && (
        <div
          role="status"
          className="inline-flex bg-white gap-2 items-center border rounded-md min-h-8 px-2 text-xs text-primary-5 font-bold"
        >
          <Icon icon="download-line" />
          {isPending
            ? appLabels.exportEnCours
            : appLabels.rapportTelechargementEnCours}
          <SpinnerLoader />
        </div>
      )}
      <ButtonMenu
        dataTest="plans.plan.menu"
        title={appLabels.editerPlan}
        icon="more-line"
        variant="grey"
        size="xs"
        menu={{
          openState: { isOpen: isMenuOpen, setIsOpen: setIsMenuOpen },
          className: 'max-w-96',
          actions: menuActions,
        }}
      />
      {restreindreFiche !== 'closed' && (
        <RestreindreFichesModal
          planId={plan.id}
          isPrivate={restreindreFiche === 'private'}
          openState={{
            isOpen: true,
            setIsOpen: () => setRestreindreFiche('closed'),
          }}
        />
      )}
      {isOpenDeletePlanModal && (
        <DeletePlanOrAxeModal
          planId={plan.id}
          axeId={plan.id}
          axeHasFiche={axeHasFiches}
          redirectURL={makeCollectivitePlansActionsListUrl({
            collectiviteId: plan.collectiviteId,
          })}
          openState={{
            isOpen: isOpenDeletePlanModal,
            setIsOpen: setIsOpenDeletePlanModal,
          }}
        />
      )}
      {isOpenDuplicateModal && (
        <DuplicatePlanModal
          planNom={plan.nom}
          isPending={isDuplicating}
          disabledReason={duplicateDisabledReason}
          onDuplicate={async (nom) => {
            await duplicatePlan({ nom });
          }}
          openState={{
            isOpen: isOpenDuplicateModal,
            setIsOpen: setIsOpenDuplicateModal,
          }}
        />
      )}
      {isOpenExportPdfModal && (
        <ExportPlanFichesModal
          planId={plan.id}
          openState={{
            isOpen: isOpenExportPdfModal,
            setIsOpen: setIsOpenExportPdfModal,
          }}
        />
      )}
      {isOpenGenerateReportModal && (
        <GenerateReportPlanModal
          plan={plan}
          onGenerationStarted={
            downloadInApp
              ? (id) => {
                  void startDownload(id);
                  setIsOpenGenerateReportModal(false);
                }
              : undefined
          }
          openState={{
            isOpen: isOpenGenerateReportModal,
            setIsOpen: setIsOpenGenerateReportModal,
          }}
        />
      )}
      {renderToast()}
    </>
  );
};
