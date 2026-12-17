import 'server-only';

import { connection } from 'next/server';

export const isPcaetPublicLaunched = async () => {
  await connection();
  return (
    process.env.PCAET_PUBLIC_LAUNCHED === 'true' ||
    process.env.ENV_NAME === 'preview'
  );
};
