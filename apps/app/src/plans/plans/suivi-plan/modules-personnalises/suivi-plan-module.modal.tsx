import { FormFilters } from '@/app/plans/fiches/list-all-fiches/filters/types';
import { FichesActionCountByModal } from '@/app/tableaux-de-bord/plans-action/fiches-action-count-by/fiches-action-count-by.modal';
import { useIsFeatureFlagEnabled } from '@/app/utils/posthog/use-is-feature-flag-enabled';
import {
  SuiviPlanModule,
  suiviPlanCountByPropertyEnumSchema,
  UpsertSuiviPlanModuleInput,
} from '@tet/domain/metrics';
import { ModalProps } from '@tet/ui';
import { useUpsertSuiviPlanModule } from '../data/use-upsert-suivi-plan-module';

const HIDDEN_FILTERS: ReadonlyArray<keyof FormFilters> = [
  'instanceGouvernanceIds',
  'notes',
  'anneesNotes',
  'hasDateDeFinPrevisionnelle',
  'noReferent',
  'noTag',
  'noThematique',
  'noPlan',
  'restreint',
  'doesBelongToSeveralPlans',
  'sharedWithCollectivites',
];

export const SuiviPlanModuleModal = ({
  planId,
  module,
  openState,
}: {
  planId: number;
  module?: SuiviPlanModule;
  openState: ModalProps['openState'];
}) => {
  const { mutate: upsertModule } = useUpsertSuiviPlanModule();
  const isSecteursEnabled = useIsFeatureFlagEnabled('is-fiche-secteurs-enabled');
  const countByProperties = isSecteursEnabled
    ? suiviPlanCountByPropertyEnumSchema.options
    : suiviPlanCountByPropertyEnumSchema.options.filter(
        (property) => property !== 'secteursReglementaires'
      );

  return (
    <FichesActionCountByModal
      openState={openState}
      initialValues={
        module
          ? {
              titre: module.titre,
              countByProperty: module.options.countByProperty,
              filtre: module.options.filtre,
            }
          : undefined
      }
      countByProperties={countByProperties}
      readonlyFilters={{ planActionIds: [planId] }}
      hiddenFilters={HIDDEN_FILTERS}
      showSecteursReglementaires={isSecteursEnabled}
      onSave={({ titre, countByProperty, filtre }) =>
        upsertModule({
          planId,
          id: module?.id,
          titre,
          options: {
            countByProperty:
              countByProperty as UpsertSuiviPlanModuleInput['options']['countByProperty'],
            filtre: { ...filtre, planActionIds: [planId] },
          },
        })
      }
    />
  );
};
