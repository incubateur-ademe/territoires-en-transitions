'use server';

import { getSiteTrpcClient } from '@/site/src/trpc/trpc-client';
import type {
  VueNationaleActiveLigne,
  VueNationaleContour,
} from '@tet/domain/demarches';
import { unstable_cache } from 'next/cache';

const UNE_HEURE = 3600;
const UN_JOUR = 24 * UNE_HEURE;

const listCollectivitesActivesCached = unstable_cache(
  () => getSiteTrpcClient().collectivites.site.listCollectivitesActives.query(),
  ['vue-nationale-actives', 'v1'],
  { revalidate: UNE_HEURE }
);

const getContourCollectiviteCached = unstable_cache(
  (code: string) =>
    getSiteTrpcClient().collectivites.site.getContourCollectivite.query({
      code,
    }),
  ['vue-nationale-contour-collectivite', 'v1'],
  { revalidate: UN_JOUR }
);

export const listCollectivitesActives = async (): Promise<
  VueNationaleActiveLigne[]
> => listCollectivitesActivesCached();

export const getContourCollectivite = async (
  code: string
): Promise<VueNationaleContour | null> => getContourCollectiviteCached(code);
