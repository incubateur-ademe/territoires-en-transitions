import { appLabels } from '@/app/labels/catalog';
import { captureException } from '@/app/utils/error-tracking/capture-exception';
import type { AppRouter } from '@tet/api';
import { getErrorMessage } from '@tet/domain/utils';
import type { TRPCClientErrorLike } from '@trpc/client';
import { useEffect, useState } from 'react';
import { isAuthenticationRequired } from './authentication-required';
import { AuthenticationRequiredPage } from './authentication-required.page';
import { ErrorCard } from './error.card';

type ErrorPageProps = {
  error: (Error & { digest?: string }) | TRPCClientErrorLike<AppRouter>;
  retry: () => void;
};

export function ErrorPage({ error, retry }: ErrorPageProps) {
  if (isAuthenticationRequired(error)) {
    return (
      <AuthenticationRequiredPage
        title={appLabels.authReconnexionTitre}
        dataTest="auth.page-reconnexion"
      />
    );
  }
  return <UnexpectedErrorPage error={error} retry={retry} />;
}

function UnexpectedErrorPage({ error, retry }: ErrorPageProps) {
  const [crashId] = useState(crypto.randomUUID());

  useEffect(() => {
    if (error) {
      captureException({ error, crashId });
    }
  }, [crashId, error]);

  return (
    <ErrorCard
      error={error}
      title={appLabels.erreurChargementPage}
      subTitle={`Erreur : ${getErrorMessage(error)}`}
      retry={retry}
      retryLabel={appLabels.rechargerPage}
      crashId={crashId}
    />
  );
}
