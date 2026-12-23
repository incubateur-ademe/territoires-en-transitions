'use client';

import { appLabels } from '@/app/labels/catalog';
import { EmptyCard, PictoPadlock } from '@tet/ui';
import { redirectToSignIn } from './authentication-required';
import { useAuthenticationRequiredPage } from './authentication-required.provider';

export function AuthenticationRequiredPage({
  title,
  dataTest,
}: {
  title: string;
  dataTest: string;
}) {
  useAuthenticationRequiredPage();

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
