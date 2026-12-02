import { readFileSync } from 'node:fs';

// Préchargé avant Next : une même image peut recevoir son identifiant au
// runtime. Sans configuration, toutes ses instances utilisent le même BUILD_ID.
process.env.NEXT_DEPLOYMENT_ID ||=
  process.env.GIT_SHORT_HASH ||
  readFileSync(new URL('./.next/BUILD_ID', import.meta.url), 'utf8').trim();
