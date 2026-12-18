import { useIsFeatureFlagEnabled } from '@/app/utils/posthog/use-is-feature-flag-enabled';
import { useQueries } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';
import { chunk } from 'es-toolkit';

export type PlanSecteursCounts =
  RouterOutput['plans']['fiches']['listPlanSecteursCounts'][number];

/** Plafond de `listPlanSecteursCounts` : au-delà, une requête par lot */
const MAX_PLAN_IDS_PER_REQUEST = 100;

export const useListPlanSecteursCounts = (
  collectiviteId: number,
  planIds: number[]
) => {
  const trpc = useTRPC();
  const isEnabled = useIsFeatureFlagEnabled('is-fiche-secteurs-enabled');
  const sortedPlanIds = [...new Set(planIds)].sort((a, b) => a - b);

  const results = useQueries({
    queries: chunk(sortedPlanIds, MAX_PLAN_IDS_PER_REQUEST).map(
      (planIdsChunk) =>
        trpc.plans.fiches.listPlanSecteursCounts.queryOptions(
          { collectiviteId, planIds: planIdsChunk },
          { enabled: isEnabled }
        )
    ),
  });

  return {
    isEnabled,
    isLoading: results.some((result) => result.isLoading),
    countsByPlanId: new Map(
      results.flatMap(
        (result) => result.data?.map((counts) => [counts.planId, counts]) ?? []
      )
    ),
  };
};
