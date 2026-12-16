import { createEnumObject } from '@tet/domain/utils';

export const FEATURE_FLAGS = [
  'is-share-fiche-enabled',
  'is-action-default-table-view-enabled',
  'is-demarche-pcaet-bypass-diagnostic-enabled',
  'is-electrification-plan-creation-enabled',
  'is-score-indicateur-enabled',
  'is-fiche-secteurs-enabled',
  'is-priorisation-enabled',
  'is-trajectoire-snbc3-enabled',
  'is-pcaet-supra-enabled',
  'is-plan-suivi-enabled',
  'is-plan-suivi-indicateurs-objectifs-enabled',
  'is-pcaet-export-enabled',
] as const;

export const FeatureFlagEnum = createEnumObject(FEATURE_FLAGS);

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[number];

/**
 * Flags multivariés des tests A/B, avec leurs variantes. PostHog impose le nom
 * `control` pour la version de référence.
 */
export const FEATURE_FLAG_EXPERIMENTS = {
  'plan-suivi-indicateurs-objectifs-lecture': ['control', 'test'],
} as const;

export type FeatureFlagExperimentKey = keyof typeof FEATURE_FLAG_EXPERIMENTS;

export type FeatureFlagVariant = 'control' | 'test';

/** Variante montrée là où les flags sont forcés : la nouveauté à essayer. */
export const FORCED_FEATURE_FLAG_VARIANT: FeatureFlagVariant = 'test';

// Environnements où tous les flags sont ouverts sans interroger PostHog : une
// preview de PR sert, comme le dev, à montrer la branche en entier.
const ENVS_WITH_ALL_FEATURE_FLAGS_ENABLED = ['dev', 'ci', 'preview'];

export function areAllFeatureFlagsEnabled(envName: string | undefined) {
  return !!envName && ENVS_WITH_ALL_FEATURE_FLAGS_ENABLED.includes(envName);
}
