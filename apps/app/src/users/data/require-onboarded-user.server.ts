import 'server-only';

import { getUserOrNull } from '@tet/api/users/user-details.fetch.server';
import { getAuthUser } from '@tet/api/utils/supabase/auth-user.server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { cache } from 'react';
import { TRPCClientError } from '@trpc/client';
import { makeSignInUrl, signUpPath } from '@/app/app/paths';
import { sanitizeNextPath } from '@/app/users/authentications/sanitize-next-path';

/**
 * Portail d'onboarding pour toutes les surfaces authentifiées. Redirige :
 *  - aucune session       → /login (avec `redirect_to` vers la page demandée)
 *  - session, sans DCP    → /signup?view=etape3 (profil à compléter)
 *
 * Renvoie sinon l'utilisateur complet (DCP + collectivités + rôles).
 * Mémoïsé via `cache()` : les layouts imbriqués qui l'appellent partagent le
 * même résultat sur une même requête (aucun fetch dupliqué).
 *
 * Remplace les redirections d'auth qui vivaient auparavant dans `proxy.ts`.
 */
export const requireOnboardedUser = cache(async () => {
  const authUser = await getAuthUser();

  if (!authUser) {
    const currentPath = (await headers()).get('x-current-path');
    redirect(makeSignInUrl(sanitizeNextPath(currentPath)));
  }

  let user;
  try {
    user = await getUserOrNull();
  } catch (error) {
    if (
      !(error instanceof TRPCClientError) ||
      error.data?.code !== 'UNAUTHORIZED'
    ) {
      throw error;
    }
    // Une session expirée n'est pas un profil incomplet.
    const currentPath = (await headers()).get('x-current-path');
    redirect(makeSignInUrl(sanitizeNextPath(currentPath)));
  }

  // Session valide (authUser présent) mais pas de DCP → complétion du profil.
  if (!user) {
    const currentPath = (await headers()).get('x-current-path');
    const params = new URLSearchParams({ view: 'etape3' });
    const next = sanitizeNextPath(currentPath);
    if (next) {
      params.set('redirect_to', next);
    }
    redirect(`${signUpPath}?${params}`);
  }

  return user;
});
