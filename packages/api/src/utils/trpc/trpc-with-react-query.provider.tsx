'use client';

import {
  QueryClientProvider,
  UseMutationResult,
  UseQueryResult,
} from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import {
  createTRPCClient,
  httpLink,
  TRPCClient,
  TRPCClientErrorLike,
} from '@trpc/client';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import { getQueryClient } from './react-query-client';

import type { AppRouter } from '@tet/backend/utils/trpc/trpc.router';
import { useEffect, useState } from 'react';
import {
  useCurrentUserId,
  useUserSession,
} from '../../users/user-context/user-provider';
import { listenForCrossTabQueryInvalidation } from '../react-query/cross-tab-invalidation';
import {
  getBrowserTrpcUrl,
  getTrpcLoggerLink,
  setCorrelationIdInContextAndGetHeader,
} from './trpc.utils';
export type { AppRouter };

export type RouterInput = inferRouterInputs<AppRouter>;
export type RouterOutput = inferRouterOutputs<AppRouter>;

type TRPCContext = ReturnType<typeof createTRPCContext<AppRouter>>;

const trpcContext = createTRPCContext<AppRouter>();

export const TRPCProvider: TRPCContext['TRPCProvider'] =
  trpcContext.TRPCProvider;
export const useTRPC: TRPCContext['useTRPC'] = trpcContext.useTRPC;
export const useTRPCClient: TRPCContext['useTRPCClient'] =
  trpcContext.useTRPCClient;

export type TRPCUseQueryResult<TData> = UseQueryResult<
  TData,
  TRPCClientErrorLike<AppRouter>
>;

export type TRPCUseMutationResult<TVariables, TData> = UseMutationResult<
  TData,
  TRPCClientErrorLike<AppRouter>,
  TVariables,
  unknown
>;

const CLIENT_HTTP_LINK = httpLink({
  url: getBrowserTrpcUrl(),
  headers: (opts) => setCorrelationIdInContextAndGetHeader(opts),
  fetch: (url, options) => {
    return fetch(url, {
      ...options,
      credentials: 'include',
    });
  },
});

export function getTrpcClient(): TRPCClient<AppRouter> {
  return createTRPCClient<AppRouter>({
    links: [getTrpcLoggerLink(), CLIENT_HTTP_LINK],
  });
}

export function TrpcWithReactQueryProvider({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [trpcClient] = useState(() => getTrpcClient());

  const queryClient = getQueryClient();

  useEffect(
    () => listenForCrossTabQueryInvalidation(queryClient),
    [queryClient]
  );

  // Le client de requêtes vit autant que l'onglet : sans purge, le compte
  // suivant verrait les données privées mises en cache pour le précédent.
  // Purge pendant le rendu, avant celui des enfants : dans un effet, ils
  // seraient d'abord rendus avec le cache de l'ancien compte. La fin de
  // session compte aussi, y compris une déconnexion faite dans un autre onglet
  // (le profil, lui, reste en mémoire jusqu'à la navigation suivante).
  const userId = useCurrentUserId();
  const hasSession = useUserSession() !== null;
  const [previous, setPrevious] = useState({ userId, hasSession });
  if (previous.userId !== userId || previous.hasSession !== hasSession) {
    const switchedAccount =
      previous.userId !== null && previous.userId !== userId;
    const sessionEnded = previous.hasSession && !hasSession;
    if (switchedAccount || sessionEnded) {
      queryClient.cancelQueries();
      queryClient.clear();
    }
    setPrevious({ userId, hasSession });
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
