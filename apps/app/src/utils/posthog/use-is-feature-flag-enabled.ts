import { ENV } from '@tet/api/environmentVariables';
import { areAllFeatureFlagsEnabled, FeatureFlagKey } from '@tet/domain/utils';
import { useFeatureFlagEnabled } from 'posthog-js/react';

export function useIsFeatureFlagEnabled(featureFlagKey: FeatureFlagKey) {
  return (
    useFeatureFlagEnabled(featureFlagKey) ||
    areAllFeatureFlagsEnabled(ENV.application_env)
  );
}
