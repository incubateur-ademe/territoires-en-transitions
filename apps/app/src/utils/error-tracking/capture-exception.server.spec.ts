import { afterEach, expect, test, vi } from 'vitest';
import { TRPCClientError } from '@trpc/client';

const { captureExceptionImmediate } = vi.hoisted(() => ({
  captureExceptionImmediate: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('server-only', () => ({}));
vi.mock('posthog-node', () => ({
  PostHog: class {
    captureExceptionImmediate = captureExceptionImmediate;
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.resetModules();
});

test.each(['preprod', undefined])(
  'attribue une erreur SSR au runtime %s en conservant son contexte',
  async (environment) => {
    vi.stubEnv('POSTHOG_KEY', 'phc_test');
    vi.stubEnv('ENV_NAME', environment);
    vi.stubEnv('APPLICATION_VERSION', 'test-release');
    const { captureServerException } = await import(
      './capture-exception.server'
    );
    const error = TRPCClientError.from({
      error: {
        code: -32003,
        message: 'Accès refusé',
        data: {
          code: 'FORBIDDEN',
          path: 'users.users.get',
          errorKey: 'UNAUTHORIZED',
        },
      },
    });

    await captureServerException(error, {
      distinctId: 'user-test',
      properties: { route_path: '/collectivite/[id]', crash_id: 'test-crash' },
    });

    expect(captureExceptionImmediate).toHaveBeenCalledWith(error, 'user-test', {
      environment: environment ?? 'unknown',
      service: 'app',
      version: 'test-release',
      route_path: '/collectivite/[id]',
      crash_id: 'test-crash',
      trpc_code: 'FORBIDDEN',
      trpc_path: 'users.users.get',
      error_key: 'UNAUTHORIZED',
    });
  }
);
