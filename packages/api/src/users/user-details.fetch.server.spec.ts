import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUserOrNull } from './user-details.fetch.server';

const { authUser, backendUser } = vi.hoisted(() => ({
  authUser: { new_email: 'admin-nouveau@exemple.fr' },
  backendUser: { current: {} as Record<string, unknown> },
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('../utils/supabase/auth-user.server', () => ({
  getAuthUser: async () => authUser,
}));
vi.mock('../utils/trpc/trpc-server-client', () => ({
  getQueryClient: () => ({ fetchQuery: async () => backendUser.current }),
  trpcInServerComponent: {
    users: { users: { get: { queryOptions: () => ({}) } } },
  },
}));

describe('getUserOrNull', () => {
  beforeEach(() => {
    backendUser.current = { id: 'user', impersonation: null };
  });

  it("expose le changement d'email en attente de l'utilisateur connecté", async () => {
    expect(await getUserOrNull()).toMatchObject({
      newEmail: 'admin-nouveau@exemple.fr',
    });
  });

  it("n'attribue pas à la cible le changement d'email en attente de l'admin", async () => {
    backendUser.current = {
      id: 'cible',
      impersonation: { sessionId: 's', impersonatorId: 'admin' },
    };

    expect((await getUserOrNull())?.newEmail).toBeUndefined();
  });
});
