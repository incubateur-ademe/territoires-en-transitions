import 'server-only';

import { getSiteServerTrpcClient } from '@/site/src/trpc/site-server-trpc-client';

export const getPagePcaetProgramme = async (pcaetId: number) => {
  const client = await getSiteServerTrpcClient();
  return client.demarches.pcaet.getPagePcaetProgramme.query({ pcaetId });
};
