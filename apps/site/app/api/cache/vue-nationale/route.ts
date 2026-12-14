import { VUE_NATIONALE_CACHE_TAG } from '@/site/app/collectivites/_components/vue-nationale/list-vue-nationale.cache';
import { createRateLimiter } from '@/site/src/utils/create-rate-limiter';
import { revalidateTag } from 'next/cache';
import { timingSafeEqual } from 'node:crypto';

const rateLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

const isSecretValide = (authorization: string | null): boolean => {
  const secret = process.env.SITE_REVALIDATE_SECRET;
  if (!secret || !authorization) {
    return false;
  }
  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(authorization);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
};

export function POST(request: Request) {
  if (!isSecretValide(request.headers.get('authorization'))) {
    return new Response(null, { status: 401 });
  }
  if (!rateLimiter.isAllowed()) {
    return new Response(null, { status: 429 });
  }

  revalidateTag(VUE_NATIONALE_CACHE_TAG, { expire: 0 });
  return new Response(null, { status: 204 });
}
