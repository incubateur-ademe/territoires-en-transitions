import { renderHook } from '@testing-library/react';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSubscribeToUserAuthEvents } from './use-subscribe-to-user-auth-events';

let contextUser: UserWithRolesAndPermissions | null = null;
vi.mock('./user-provider', () => ({
  useUserContext: () => ({ user: contextUser }),
}));

const buildUser = (
  id: string,
  impersonation: UserWithRolesAndPermissions['impersonation'] = null
) =>
  ({
    id,
    email: `${id}@example.com`,
    nom: 'Nom',
    prenom: 'Prénom',
    telephone: null,
    cguAccepteesLe: null,
    roles: [],
    permissions: [],
    collectivites: [],
    impersonation,
  } as UserWithRolesAndPermissions);

const admin = buildUser('admin');
const impersonatedTarget = buildUser('cible', {
  sessionId: 'session',
  impersonatorId: admin.id,
  expiresAt: '2026-12-21T10:30:00.000Z',
});

const renderSubscriber = () => {
  const onSignIn = vi.fn();
  const onSignOut = vi.fn();
  const { rerender } = renderHook(() =>
    useSubscribeToUserAuthEvents({ onSignIn, onSignOut })
  );
  return { onSignIn, onSignOut, rerender };
};

describe('useSubscribeToUserAuthEvents', () => {
  beforeEach(() => {
    contextUser = null;
  });

  it("identifie l'utilisateur connecté", () => {
    contextUser = admin;
    const { onSignIn, onSignOut } = renderSubscriber();

    expect(onSignIn).toHaveBeenCalledExactlyOnceWith(admin);
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("n'identifie jamais la cible d'une session « en tant que » et efface l'identité déjà posée", () => {
    contextUser = impersonatedTarget;
    const { onSignIn, onSignOut } = renderSubscriber();

    expect(onSignIn).not.toHaveBeenCalled();
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("déconnecte l'admin, une seule fois, quand l'onglet passe en session « en tant que »", () => {
    contextUser = admin;
    const { onSignIn, onSignOut, rerender } = renderSubscriber();

    contextUser = impersonatedTarget;
    rerender();
    rerender();

    expect(onSignIn).toHaveBeenCalledExactlyOnceWith(admin);
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});
