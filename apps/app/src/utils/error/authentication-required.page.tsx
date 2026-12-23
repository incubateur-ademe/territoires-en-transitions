'use client';

import { makeSignInUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { sanitizeNextPath } from '@/app/users/authentications/sanitize-next-path';
import { EmptyCard, PictoPadlock } from '@tet/ui';

function redirectToSignIn() {
  const { pathname, search, hash } = window.location;
  const next = sanitizeNextPath(pathname + search + hash);
  window.location.replace(makeSignInUrl(next));
}

export function AuthenticationRequiredPage({
  title,
  dataTest,
}: {
  title: string;
  dataTest: string;
}) {
  return (
    <EmptyCard
      picto={PictoPadlock}
      title={title}
      actions={[
        {
          dataTest: `${dataTest}.se-connecter`,
          children: appLabels.seConnecter,
          onClick: redirectToSignIn,
        },
        {
          dataTest: `${dataTest}.recharger`,
          children: appLabels.rechargerPage,
          variant: 'outlined',
          onClick: () => window.location.reload(),
        },
      ]}
    />
  );
}
