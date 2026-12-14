import 'server-only';

import { getSiteServerTrpcClient } from '@/site/src/trpc/site-server-trpc-client';
import { TRPCClientError } from '@trpc/client';
import { cache } from 'react';

const isNotFound = (error: unknown) =>
  error instanceof TRPCClientError && error.data?.code === 'NOT_FOUND';

export const getPagePcaetEnTete = cache(async (pcaetId: number) => {
  const client = await getSiteServerTrpcClient();
  try {
    return await client.demarches.pcaet.getPagePcaetEnTete.query({ pcaetId });
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
});

export const getPagePcaetDiagnostic = async (pcaetId: number) => {
  const client = await getSiteServerTrpcClient();
  return client.demarches.pcaet.getPagePcaetDiagnostic.query({ pcaetId });
};

export const getPcaetApplicable = async (collectiviteCode: string) => {
  const client = await getSiteServerTrpcClient();
  return client.demarches.pcaet.getPcaetApplicable.query({ collectiviteCode });
};
