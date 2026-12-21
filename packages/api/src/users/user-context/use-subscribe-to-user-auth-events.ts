import { UserWithRolesAndPermissions } from '@tet/domain/users';
import { useState } from 'react';
import { useUserContext } from './user-provider';

export function useSubscribeToUserAuthEvents({
  onSignIn: onSignedIn,
  onSignOut: onSignedOut,
}: {
  onSignIn?: (user: UserWithRolesAndPermissions) => void;
  onSignOut?: () => void;
}) {
  const { user: contextUser } = useUserContext();

  // Sous « se connecter en tant que », l'utilisateur affiché est la cible et
  // non celui qui agit : aucun outil tiers (PostHog, Crisp) ne doit l'identifier.
  // On le traite comme une déconnexion, qui efface aussi l'identité de l'admin.
  const isImpersonated = !!contextUser?.impersonation;
  const authedUser = isImpersonated ? null : contextUser;

  const [user, setUser] = useState<UserWithRolesAndPermissions | null>(null);
  const [wasImpersonated, setWasImpersonated] = useState(false);

  if (isImpersonated !== wasImpersonated) {
    setWasImpersonated(isImpersonated);
    // Sans compte déjà suivi, la déconnexion ci-dessous ne passerait pas.
    if (isImpersonated && !user) {
      onSignedOut?.();
    }
  }

  if (authedUser && user !== authedUser) {
    // Autre compte dans le même onglet : on ferme d'abord la session du
    // précédent (support, données en cache…).
    if (user && user.id !== authedUser.id) {
      onSignedOut?.();
    }
    setUser(authedUser);
    onSignedIn?.(authedUser);
  }

  if (!authedUser && user) {
    setUser(null);
    onSignedOut?.();
  }
}
