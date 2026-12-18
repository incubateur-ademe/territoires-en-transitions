import { appLabels } from '@/app/labels/catalog';
import { PCAET_PLAN_TYPE_KEY } from '@tet/domain/demarches';
import {
  AiPlanImportProfileEnum,
  AI_PLAN_IMPORT_DOCUMENT_FORMATS,
  type AiPlanImportProfile,
  type PlanType,
} from '@tet/domain/plans';
import {
  electrificationImportConfig,
  isElectrificationPlanType,
} from './electrification/config/electrification-import.config';

export type AiImportFormConfig = {
  profile: AiPlanImportProfile;
  fileExtensions: readonly string[];
  fileHint: string;
  formatError: string;
  description: string;
  /** Absentes : l'utilisateur choisit ces options dans le formulaire. */
  fixedExtractionOptions?: {
    instructions: string;
    withVerifications: boolean;
    withSousActions: boolean;
  };
};

export const genericImportConfig: AiImportFormConfig = {
  profile: AiPlanImportProfileEnum.GENERIC,
  fileExtensions: Object.values(AI_PLAN_IMPORT_DOCUMENT_FORMATS).map(
    ({ extension }) => extension
  ),
  fileHint: appLabels.importPlanIaFormatsAcceptes,
  formatError: appLabels.importPlanIaFormatNonSupporte,
  description: appLabels.importPlanIaDescription,
};

const pcaetImportConfig: AiImportFormConfig = {
  ...genericImportConfig,
  profile: AiPlanImportProfileEnum.PCAET,
};

/** La sélection du type choisit aussi son contrat documentaire, sans repli. */
export const getAiImportFormConfig = (
  planType?: PlanType
): AiImportFormConfig => {
  if (isElectrificationPlanType(planType)) {
    return electrificationImportConfig;
  }
  if (
    planType?.categorie === PCAET_PLAN_TYPE_KEY.categorie &&
    planType.type === PCAET_PLAN_TYPE_KEY.type
  ) {
    return pcaetImportConfig;
  }
  return genericImportConfig;
};
