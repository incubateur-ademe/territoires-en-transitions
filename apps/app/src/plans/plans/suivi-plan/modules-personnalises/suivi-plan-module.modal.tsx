import { FormFilters } from '@/app/plans/fiches/list-all-fiches/filters/types';
import { FichesActionCountByModal } from '@/app/tableaux-de-bord/plans-action/fiches-action-count-by/fiches-action-count-by.modal';
import { useFeatureFlagState } from '@/app/utils/posthog/use-is-feature-flag-enabled';
import {
  SuiviPlanModule,
  suiviPlanCountByPropertyEnumSchema,
  UpsertSuiviPlanModuleInput,
} from '@tet/domain/metrics';
import { ModalProps } from '@tet/ui';
import { omit } from 'es-toolkit';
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
  const secteursFlagState = useFeatureFlagState('is-fiche-secteurs-enabled');
  const isSecteursEnabled = secteursFlagState ?? false;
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
              // flag désactivé : un secteur enregistré filtrerait sans être
              // affiché ; il est retiré du module à son prochain enregistrement.
              // Flag encore inconnu : le filtre est conservé, la modale figeant
              // ses valeurs initiales (un échec de chargement vaut désactivé)
              filtre:
                secteursFlagState === false
                  ? omit(module.options.filtre, ['secteursReglementaires'])
                  : module.options.filtre,
            }
          : undefined
      }
      countByProperties={countByProperties}
      readonlyFilters={{ planActionIds: [planId] }}
      hiddenFilters={
        isSecteursEnabled
          ? HIDDEN_FILTERS
          : [...HIDDEN_FILTERS, 'secteursReglementaires']
      }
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
