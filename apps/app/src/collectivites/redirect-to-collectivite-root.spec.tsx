import { render } from '@testing-library/react';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import type { UserRolesAndPermissions } from '@tet/domain/users';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { replace, useCurrentCollectivite } = vi.hoisted(() => ({
  replace: vi.fn(),
  useCurrentCollectivite: vi.fn(),
}));

/** Un visiteur sans rôle propre dans la collectivité (ex. le support). */
const user: UserRolesAndPermissions = {
  roles: [],
  permissions: [],
  collectivites: [],
};

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@tet/api/collectivites', () => ({ useCurrentCollectivite }));
vi.mock('@tet/api/users', () => ({ useUser: () => user }));

import { RedirectToCollectiviteRoot } from './redirect-to-collectivite-root';

const COLLECTIVITE_ID = 1234;

describe('RedirectToCollectiviteRoot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('envoie une collectivité ordinaire vers son tableau de bord', () => {
    useCurrentCollectivite.mockReturnValue({
      collectiviteId: COLLECTIVITE_ID,
      collectiviteType: collectiviteTypeEnum.EPCI,
    });

    render(<RedirectToCollectiviteRoot />);

    expect(replace).toHaveBeenCalledWith(
      `/collectivite/${COLLECTIVITE_ID}/tableau-de-bord/synthetique`
    );
  });

  test("envoie un service déconcentré vers ses demandes d'avis", () => {
    useCurrentCollectivite.mockReturnValue({
      collectiviteId: COLLECTIVITE_ID,
      collectiviteType: collectiviteTypeEnum.DREAL,
    });

    render(<RedirectToCollectiviteRoot />);

    expect(replace).toHaveBeenCalledWith(
      `/collectivite/${COLLECTIVITE_ID}/demandes-avis`
    );
  });
});
