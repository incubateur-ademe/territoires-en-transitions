import { useIsFeatureFlagEnabled } from '@/app/utils/posthog/use-is-feature-flag-enabled';

/**
 * Les exports PCAET (classeurs d'un dépôt, export multi-dépôts d'un service
 * instructeur) : masqués tant que le flag n'est pas connu ou est inactif.
 */
export function useIsPcaetExportEnabled(): boolean {
  return useIsFeatureFlagEnabled('is-pcaet-export-enabled');
}
