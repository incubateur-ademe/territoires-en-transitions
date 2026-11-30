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
  const { user: authedUser } = useUserContext();

  const [user, setUser] = useState<UserWithRolesAndPermissions | null>(null);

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
