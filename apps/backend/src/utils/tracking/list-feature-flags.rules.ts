import {
  FEATURE_FLAG_EXPERIMENTS,
  FEATURE_FLAGS,
  FORCED_FEATURE_FLAG_VARIANT,
} from '@tet/domain/utils';
import type { FeatureFlags } from './event-tracker.interface';

/**
 * Tous les flags connus à la même valeur ; les tests A/B suivent, sur la
 * variante forcée ou hors test.
 */
export function buildUniformFeatureFlags(value: boolean): FeatureFlags {
  return Object.fromEntries([
    ...FEATURE_FLAGS.map((key) => [key, value]),
    ...Object.keys(FEATURE_FLAG_EXPERIMENTS).map((key) => [
      key,
      value ? FORCED_FEATURE_FLAG_VARIANT : null,
    ]),
  ]) as FeatureFlags;
}

/**
 * Ramène la réponse de PostHog aux seuls flags connus de l'application, en
 * booléens. Comme `isFeatureEnabled` de posthog-node, un variant (chaîne) vaut
 * actif ; un flag absent de la réponse vaut inactif.
 *
 * Les flags des tests A/B gardent le nom de leur variante, `null` si PostHog
 * n'en renvoie pas une connue.
 */
export function toFeatureFlags(
  values: Record<string, string | boolean> | undefined
): FeatureFlags {
  return Object.fromEntries([
    ...FEATURE_FLAGS.map((key) => {
      const value = values?.[key];
      return [key, value !== undefined && value !== false];
    }),
    ...Object.entries(FEATURE_FLAG_EXPERIMENTS).map(([key, variants]) => [
      key,
      variants.find((variant) => variant === values?.[key]) ?? null,
    ]),
  ]) as FeatureFlags;
}
