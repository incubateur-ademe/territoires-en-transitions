import { createEnumObject } from '@tet/domain/utils';

const FEATURE_FLAGS = [
  'is-share-fiche-enabled',
  'is-action-default-table-view-enabled',
  'is-demarche-pcaet-enabled',
  'is-demarche-pcaet-bypass-diagnostic-enabled',
  'is-ai-plan-import-enabled',
  'is-electrification-plan-creation-enabled',
  'is-score-indicateur-enabled',
  'is-fiche-secteurs-enabled',
  'is-priorisation-enabled',
  'is-trajectoire-snbc3-enabled',
  'is-pcaet-supra-enabled',
  'is-plan-suivi-enabled',
  'is-plan-suivi-indicateurs-objectifs-enabled',
] as const;

export const FeatureFlagEnum = createEnumObject(FEATURE_FLAGS);

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[number];

// Environnements où tous les flags sont ouverts sans interroger PostHog : une
// preview de PR sert, comme le dev, à montrer la branche en entier.
const ENVS_WITH_ALL_FEATURE_FLAGS_ENABLED = ['dev', 'ci', 'preview'];

export function areAllFeatureFlagsEnabled(envName: string | undefined) {
  return !!envName && ENVS_WITH_ALL_FEATURE_FLAGS_ENABLED.includes(envName);
}
