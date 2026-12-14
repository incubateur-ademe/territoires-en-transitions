import 'server-only';

import { getSiteServerTrpcClient } from '@/site/src/trpc/site-server-trpc-client';

export const getResumePcaetCollectivite = async (collectiviteCode: string) => {
  try {
    const client = await getSiteServerTrpcClient();
    return await client.demarches.pcaet.getResumePcaetCollectivite.query({
      collectiviteCode,
    });
  } catch {
    return null;
  }
};
