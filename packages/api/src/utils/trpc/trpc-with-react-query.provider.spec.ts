// @vitest-environment node
import type { AppRouter } from '@tet/backend/utils/trpc/trpc.router';
import { IMPERSONATION_STATE_CHANGED_ERROR } from '@tet/domain/users';
import { createTRPCClient, TRPCClientError, TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getQueryClient } from './react-query-client';
import { impersonationStateChangedLink } from './trpc-with-react-query.provider';

const failWith =
  (errorKey: string): TRPCLink<AppRouter> =>
  () =>
  () =>
    observable((observer) => {
      observer.error(
        TRPCClientError.from({
          error: {
            code: -32009,
            message: 'refusé',
            data: { code: 'CONFLICT', httpStatus: 409, errorKey },
          },
        })
      );
    });

const clientFailingWith = (errorKey: string) =>
  createTRPCClient<AppRouter>({
    links: [impersonationStateChangedLink, failWith(errorKey)],
  });

describe('impersonationStateChangedLink', () => {
  const assign = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('window', { location: { assign } });
    getQueryClient().setQueryData(['cached'], 'donnée de la page');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    assign.mockReset();
  });

  it("laisse la page en place sur une autre erreur, l'erreur parvenant à l'appelant", async () => {
    await expect(
      clientFailingWith('COLLECTIVITE_EXISTE_DEJA').users.users.get.query()
    ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });

    expect(assign).not.toHaveBeenCalled();
    expect(getQueryClient().getQueryData(['cached'])).toBe('donnée de la page');
  });

  it('vide le cache et recharge la page une seule fois quand la session « en tant que » a changé', async () => {
    const client = clientFailingWith(IMPERSONATION_STATE_CHANGED_ERROR);

    await expect(client.users.users.get.query()).rejects.toMatchObject({
      data: { errorKey: IMPERSONATION_STATE_CHANGED_ERROR },
    });
    await expect(
      client.users.impersonations.stop.mutate()
    ).rejects.toBeInstanceOf(TRPCClientError);

    expect(getQueryClient().getQueryData(['cached'])).toBeUndefined();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('/');
  });
});
