'use client';

import { clearAllDossierInstructionCookies } from '@/app/demarches/pcaet/instruction/dossier-instruction-cookie';
import { clearDraftFinanceursStorage } from '@/app/plans/fiches/show-fiche/content/moyens/financeurs/use-draft-financeurs-storage';
import { useQueryClient } from '@tanstack/react-query';
import { signOutUser } from '@tet/api/utils/supabase/sign-out-user.server';
import { Event, useEventTracker } from '@tet/ui';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';

export function useLogout() {
  const router = useRouter();
  const trackEvent = useEventTracker();
  const queryClient = useQueryClient();

  return async (event?: MouseEvent<HTMLAnchorElement>) => {
    event?.preventDefault();

    clearAllDossierInstructionCookies();
    const { oidcLogoutUrl } = await signOutUser();

    // Rien de la session ne doit survivre dans le navigateur : conversation
    // de support, données en cache, brouillons de fiches.
    void import('@/app/lib/crisp.widget')
      .then(({ resetCrispUser }) => resetCrispUser())
      .catch(() => undefined);
    queryClient.cancelQueries();
    queryClient.clear();
    clearDraftFinanceursStorage();

    // Posé avant la navigation : PostHog vide sa file au `pagehide`.
    trackEvent(Event.auth.logout, {
      methode: oidcLogoutUrl ? 'oidc' : 'classique',
    });

    if (oidcLogoutUrl) {
      // Navigation navigateur complète : l'URL est cross-origin (domaine
      // `api.*`), le router Next ne sait pas la suivre.
      window.location.href = oidcLogoutUrl;
      return;
    }

    router.push('/');
    router.refresh();
  };
}
