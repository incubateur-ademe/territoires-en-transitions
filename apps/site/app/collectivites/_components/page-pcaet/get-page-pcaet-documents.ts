import 'server-only';

import { getSiteServerTrpcClient } from '@/site/src/trpc/site-server-trpc-client';

export const getPagePcaetDocuments = async (pcaetId: number) => {
  const client = await getSiteServerTrpcClient();
  return client.demarches.pcaet.getPagePcaetDocuments.query({ pcaetId });
};
