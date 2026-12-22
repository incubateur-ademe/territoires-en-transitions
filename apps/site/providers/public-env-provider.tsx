'use client';

import { PUBLIC_ENV_GLOBAL, type PublicEnv } from '@tet/api/public-env';
import { PublicEnvScript } from '@tet/api/public-env.script';
import { type ReactNode, useState } from 'react';

export function PublicEnvProvider({
  env,
  nonce,
  children,
}: {
  env: PublicEnv;
  nonce: string;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(
    () => typeof window === 'undefined' || !!window[PUBLIC_ENV_GLOBAL]
  );

  // Sur certaines 404, Next.js omet le script du HTML initial. React ne
  // l'exécute pas au montage, il faut alors initialiser la configuration ici.
  function onScriptMount(script: HTMLScriptElement | null) {
    if (script) {
      window[PUBLIC_ENV_GLOBAL] ??= env;
      setReady(true);
    }
  }

  return (
    <>
      <PublicEnvScript
        nonce={nonce}
        env={env}
        ref={ready ? undefined : onScriptMount}
      />
      {ready && children}
    </>
  );
}
