'use client';

import { appLabels } from '@/app/labels/catalog';
import {
  type MutationCacheNotifyEvent,
  type QueryCacheNotifyEvent,
  useQueryClient,
} from '@tanstack/react-query';
import { Alert, Button, ModalStackProvider } from '@tet/ui';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import {
  isAuthenticationRequired,
  redirectToSignIn,
} from './authentication-required';

const RecoveryPageContext = createContext<(() => () => void) | null>(null);

export function useAuthenticationRequiredPage() {
  const registerPage = use(RecoveryPageContext);
  useLayoutEffect(() => registerPage?.(), [registerPage]);
}

export function AuthenticationRequiredProvider({
  children,
}: {
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [display, setDisplay] = useState<'hidden' | 'alert' | 'page'>('hidden');

  // La page dédiée a priorité, même si plusieurs appels échouent en parallèle.
  const registerPage = useCallback(() => {
    setDisplay('page');
    return () => setDisplay('hidden');
  }, []);

  useEffect(() => {
    function onEvent(event: QueryCacheNotifyEvent | MutationCacheNotifyEvent) {
      if (
        event.type === 'updated' &&
        event.action.type === 'error' &&
        isAuthenticationRequired(event.action.error)
      ) {
        setDisplay((current) => (current === 'page' ? current : 'alert'));
      }
    }

    const unsubscribeQueries = queryClient.getQueryCache().subscribe(onEvent);
    const unsubscribeMutations = queryClient
      .getMutationCache()
      .subscribe(onEvent);
    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient]);

  const notice = display === 'alert' && (
    <div
      role="alert"
      data-test="auth.reconnexion"
      className="fixed top-4 right-4 left-4 z-side-panel max-h-80vh overflow-y-auto rounded-lg shadow-lg sm:left-auto sm:max-w-md"
    >
      <Alert
        state="warning"
        title={appLabels.authReconnexionTitre}
        description={appLabels.authReconnexionConseil}
        footer={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={redirectToSignIn}
              dataTest="auth.reconnexion.se-connecter"
            >
              {appLabels.seConnecter}
            </Button>
            <Button
              size="sm"
              variant="outlined"
              onClick={() => setDisplay('hidden')}
              dataTest="auth.reconnexion.fermer"
            >
              {appLabels.fermer}
            </Button>
          </div>
        }
      />
    </div>
  );
  return (
    <RecoveryPageContext value={registerPage}>
      <ModalStackProvider notice={notice}>{children}</ModalStackProvider>
    </RecoveryPageContext>
  );
}
