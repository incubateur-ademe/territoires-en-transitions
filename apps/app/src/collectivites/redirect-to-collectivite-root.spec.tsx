import { render } from '@testing-library/react';
import { SupabaseProvider } from '@tet/api';
import { UserProvider, UserProviderStoreClient } from '@tet/api/users';
import {
  collectiviteTypeEnum,
  defaultCollectivitePreferences,
} from '@tet/domain/collectivites';
import {
  CollectiviteRole,
  CollectiviteRolesAndPermissions,
  UserWithRolesAndPermissions,
} from '@tet/domain/users';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { router, useCurrentCollectivite } = vi.hoisted(() => ({
  router: { replace: vi.fn() },
  useCurrentCollectivite: vi.fn(),
}));

/** Un visiteur sans rôle propre dans la collectivité (ex. le support). */
const visiteur: UserWithRolesAndPermissions = {
  id: 'visiteur',
  nom: 'Test',
  prenom: 'Camille',
  email: 'camille@example.org',
  telephone: null,
  cguAccepteesLe: null,
  roles: [],
  permissions: [],
  collectivites: [],
};

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@tet/api/collectivites', () => ({ useCurrentCollectivite }));
vi.mock('@supabase/ssr', () => ({
  createBrowserClient: () => ({
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  }),
}));

import { RedirectToCollectiviteRoot } from './redirect-to-collectivite-root';

const COLLECTIVITE_ID = 1234;

const redirect = (user: UserWithRolesAndPermissions) => (
  <SupabaseProvider cookieOptions={{}}>
    <UserProvider>
      <UserProviderStoreClient user={user}>
        <RedirectToCollectiviteRoot />
      </UserProviderStoreClient>
    </UserProvider>
  </SupabaseProvider>
);

describe('RedirectToCollectiviteRoot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('ne redirige jamais avec les droits du compte précédent', () => {
    useCurrentCollectivite.mockReturnValue({
      collectiviteId: COLLECTIVITE_ID,
      collectiviteType: collectiviteTypeEnum.EPCI,
    });

    const { rerender } = render(redirect(visiteur));

    expect(router.replace).toHaveBeenCalledWith(
      `/collectivite/${COLLECTIVITE_ID}/tableau-de-bord/synthetique`
    );

    const autreCollectivite: CollectiviteRolesAndPermissions = {
      collectiviteId: 5678,
      collectiviteNom: 'Autre collectivité',
      collectiviteType: collectiviteTypeEnum.EPCI,
      collectiviteAccesRestreint: false,
      collectivitePreferences: defaultCollectivitePreferences,
      role: CollectiviteRole.LECTURE,
      permissions: [],
      audits: [],
    };
    useCurrentCollectivite.mockReturnValue(autreCollectivite);
    router.replace.mockClear();
    rerender(
      redirect({
        ...visiteur,
        id: 'membre',
        collectivites: [autreCollectivite],
      })
    );

    expect(router.replace).toHaveBeenCalledExactlyOnceWith(
      `/collectivite/${autreCollectivite.collectiviteId}/tableau-de-bord/personnel`
    );
  });

  test("envoie un service déconcentré vers ses demandes d'avis", () => {
    useCurrentCollectivite.mockReturnValue({
      collectiviteId: COLLECTIVITE_ID,
      collectiviteType: collectiviteTypeEnum.DREAL,
    });

    render(redirect(visiteur));

    expect(router.replace).toHaveBeenCalledWith(
      `/collectivite/${COLLECTIVITE_ID}/demandes-avis`
    );
  });
});
