'use client';

import { appLabels } from '@/app/labels/catalog';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import { Alert, Button } from '@tet/ui';
import { useStopImpersonation } from './data/use-impersonation';

/**
 * Bandeau permanent d'une session « se connecter en tant que », sans bouton de
 * fermeture : on ne le quitte qu'en quittant la session.
 */
export function ImpersonationAlert({
  user,
}: {
  user: UserWithRolesAndPermissions;
}) {
  const trpc = useTRPC();
  const { mutate: stopImpersonation, isPending } = useStopImpersonation();
  const expiresAt = user.impersonation?.expiresAt;

  // Sans horloge locale, qui peut dériver : une fois la session finie, le
  // backend refuse cette requête et la page est rechargée avec l'identité de
  // l'admin (cf. `impersonationStateChangedLink`).
  useQuery(
    trpc.users.users.get.queryOptions(undefined, {
      enabled: !!expiresAt,
      refetchInterval: 60_000,
    })
  );

  if (!expiresAt) {
    return null;
  }

  return (
    <div
      className="sticky top-0 z-tooltip"
      data-test="users.en-tant-que.bandeau"
    >
      <Alert
        state="error"
        customIcon="user-shared-line"
        title={appLabels.enTantQueBandeau({
          prenom: user.prenom,
          nom: user.nom,
          email: user.email,
          heureFin: new Date(expiresAt).toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        })}
        footer={
          <Button
            size="sm"
            onClick={() => stopImpersonation()}
            disabled={isPending}
            dataTest="users.en-tant-que.quitter"
          >
            {appLabels.enTantQueQuitter}
          </Button>
        }
      />
    </div>
  );
}
