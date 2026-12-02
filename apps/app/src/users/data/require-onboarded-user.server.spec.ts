import { getUser } from '@tet/api/users/user-details.fetch.server';
import { TRPCClientError } from '@trpc/client';
import { beforeEach, expect, test, vi } from 'vitest';
import { requireOnboardedUser } from './require-onboarded-user.server';

const { fetchQuery, redirect } = vi.hoisted(() => ({
  fetchQuery: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock('server-only', () => ({}));
vi.mock('@tet/api/utils/supabase/auth-user.server', () => ({
  getAuthUser: async () => ({ id: 'user-test' }),
}));
vi.mock('@tet/api/utils/trpc/trpc-server-client', () => ({
  getQueryClient: () => ({ fetchQuery }),
  trpcInServerComponent: {
    users: { users: { get: { queryOptions: () => ({}) } } },
  },
}));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({ 'x-current-path': '/collectivite/20/plans' }),
}));

const apiError = (code: string) =>
  TRPCClientError.from({
    error: { code: -32001, message: code, data: { code } },
  });

beforeEach(() => {
  vi.clearAllMocks();
});

test('revient à la connexion avec la destination si la session expire avant le chargement du profil', async () => {
  fetchQuery.mockRejectedValue(apiError('UNAUTHORIZED'));

  await expect(requireOnboardedUser()).rejects.toThrow('NEXT_REDIRECT:');
  const destination = new URL(redirect.mock.calls[0][0], 'https://app.test');
  expect(destination.pathname).toBe('/login');
  expect(destination.searchParams.get('redirect_to')).toBe(
    '/collectivite/20/plans'
  );
});

test('conserve le parcours de complétion pour un profil absent', async () => {
  fetchQuery.mockRejectedValue(apiError('NOT_FOUND'));

  await expect(requireOnboardedUser()).rejects.toThrow('NEXT_REDIRECT:');
  const destination = new URL(redirect.mock.calls[0][0], 'https://app.test');
  expect(destination.pathname).toBe('/signup');
  expect(destination.searchParams.get('view')).toBe('etape3');
  expect(destination.searchParams.get('redirect_to')).toBe(
    '/collectivite/20/plans'
  );
});

test('redirige aussi les surfaces utilisant directement getUser si la session a expiré', async () => {
  fetchQuery.mockRejectedValue(apiError('UNAUTHORIZED'));

  await expect(getUser()).rejects.toThrow('NEXT_REDIRECT:/');
  expect(redirect).toHaveBeenCalledWith('/');
});

test.each(['FORBIDDEN', 'INTERNAL_SERVER_ERROR'])(
  'ne transforme pas une erreur %s en déconnexion',
  async (code) => {
    const error = apiError(code);
    fetchQuery.mockRejectedValue(error);

    await expect(requireOnboardedUser()).rejects.toBe(error);
    await expect(getUser()).rejects.toBe(error);
    expect(redirect).not.toHaveBeenCalled();
  }
);
