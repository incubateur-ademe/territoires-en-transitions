import { ENV } from '@tet/api/environmentVariables';
import {
  areAllFeatureFlagsEnabled,
  FeatureFlagExperimentKey,
  FeatureFlagVariant,
  FORCED_FEATURE_FLAG_VARIANT,
} from '@tet/domain/utils';
import { useListFeatureFlags } from './use-list-feature-flags';

/**
 * Variante d'un test A/B pour l'utilisateur et la collectivité courante :
 * `null` hors du test, ou tant que les flags ne sont pas connus.
 *
 * `isForced` en dev, en CI et en preview, où la variante à l'essai s'affiche
 * sans tirage : à ne pas compter dans les résultats.
 */
export function useFeatureFlagVariant(key: FeatureFlagExperimentKey): {
  variant: FeatureFlagVariant | null;
  isForced: boolean;
} {
  const isForced = areAllFeatureFlagsEnabled(ENV.application_env);
  const { data } = useListFeatureFlags({ enabled: !isForced });

  return {
    variant: isForced ? FORCED_FEATURE_FLAG_VARIANT : data?.[key] ?? null,
    isForced,
  };
}
