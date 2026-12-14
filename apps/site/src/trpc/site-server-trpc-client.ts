import 'server-only';

import type { AppRouter } from '@tet/api';
import { getTrpcLoggerLink, getTrpcUrl } from '@tet/api/utils/trpc/trpc.utils';
import { createTRPCClient, httpLink, TRPCClient } from '@trpc/client';
import { headers } from 'next/headers';

export async function getSiteServerTrpcClient(): Promise<
  TRPCClient<AppRouter>
> {
  const requestHeaders = await headers();
  const visitorIp =
    requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    requestHeaders.get('x-real-ip') ||
    undefined;

  return createTRPCClient<AppRouter>({
    links: [
      getTrpcLoggerLink(),
      httpLink({
        url: getTrpcUrl(),
        headers: visitorIp ? { 'x-forwarded-for': visitorIp } : {},
      }),
    ],
  });
}
