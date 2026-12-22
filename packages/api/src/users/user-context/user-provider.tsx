'use client';

import { Session } from '@supabase/supabase-js';
import {
  NO_IMPERSONATION_SESSION,
  UserWithRolesAndPermissions,
} from '@tet/domain/users';
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AuthHeaders,
  getAuthHeaders,
} from '../../utils/supabase/get-auth-headers';
import { useSupabase } from '../../utils/supabase/use-supabase';

type UserContextProps = {
  user: UserWithRolesAndPermissions | null;
  setUser: (user: UserWithRolesAndPermissions | null) => void;

  session: Session | null;
  authHeaders: AuthHeaders;
};

const UserContext = createContext<UserContextProps | null>(null);

export function useUserContext() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUserContext doit être utilisé dans un UserProvider');
  }

  return context;
}

export function useUser() {
  const { user } = useUserContext();
  if (!user) {
    throw new Error('user has not been authenticated yet');
  }
  return user;
}

/** Identifiant de l'utilisateur courant, `null` hors `UserProvider` ou déconnecté. */
export function useCurrentUserId(): string | null {
  return useContext(UserContext)?.user?.id ?? null;
}

/**
 * Session « en tant que » que la page affiche : `none` hors usurpation,
 * `undefined` tant qu'aucun utilisateur n'est chargé.
 */
export function useDisplayedImpersonationSessionId(): string | undefined {
  const user = useContext(UserContext)?.user;
  return user
    ? user.impersonation?.sessionId ?? NO_IMPERSONATION_SESSION
    : undefined;
}

/**
 * Vrai sous « se connecter en tant que ». Le navigateur garde alors la session
 * GoTrue de l'admin : une écriture directe dans GoTrue (`supabase.auth.*`) ou
 * une liaison d'identité modifierait son compte, pas celui affiché. Lisible
 * aussi hors des pages authentifiées.
 */
export function useIsImpersonating(): boolean {
  return !!useContext(UserContext)?.user?.impersonation;
}

export function useUserSession(): Session | null {
  const context = useContext(UserContext);
  if (!context) {
    return null;
  }

  return context.session;
}

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const supabase = useSupabase();

  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<UserWithRolesAndPermissions | null>(null);

  const authHeaders = useMemo(() => getAuthHeaders(session), [session]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
      } else if (session) {
        setSession(session);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  return (
    <UserContext value={{ user, setUser, session, authHeaders }}>
      {children}
    </UserContext>
  );
};
