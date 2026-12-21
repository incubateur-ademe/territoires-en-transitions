'use client';

import { homePath } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import { Alert, Button } from '@tet/ui';
import { useEffect } from 'react';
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
  const { mutate: stopImpersonation, isPending } = useStopImpersonation();
  const expiresAt = user.impersonation?.expiresAt;

  // À l'expiration, le serveur rend son identité à l'admin : la page affichée
  // ne doit pas continuer à se présenter comme celle de la cible.
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setTimeout(
      () => window.location.assign(homePath),
      Math.max(Date.parse(expiresAt) - Date.now(), 0)
    );
    return () => clearTimeout(timer);
  }, [expiresAt]);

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
