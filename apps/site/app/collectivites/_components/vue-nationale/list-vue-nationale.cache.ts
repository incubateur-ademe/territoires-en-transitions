import 'server-only';

import { getSiteTrpcClient } from '@/site/src/trpc/trpc-client';
import type { VueNationalePcaetLigne } from '@tet/domain/demarches';
import { unstable_cache } from 'next/cache';

export const VUE_NATIONALE_CACHE_TAG = 'vue-nationale';

const VUE_NATIONALE_CACHE_KEY = [VUE_NATIONALE_CACHE_TAG, 'v4'];

const VUE_NATIONALE_CACHE_TTL_SECONDS = 3600;

const listVueNationaleCached = unstable_cache(
  () => getSiteTrpcClient().demarches.pcaet.listVueNationale.query(),
  VUE_NATIONALE_CACHE_KEY,
  {
    tags: [VUE_NATIONALE_CACHE_TAG],
    revalidate: VUE_NATIONALE_CACHE_TTL_SECONDS,
  }
);

export async function listVueNationale(): Promise<
  VueNationalePcaetLigne[] | null
> {
  try {
    return await listVueNationaleCached();
  } catch (error) {
    console.error('[listVueNationale]', error);
    return null;
  }
}
