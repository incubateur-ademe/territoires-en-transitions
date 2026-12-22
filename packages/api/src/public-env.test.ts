import { afterEach, expect, it, vi } from 'vitest';
import { getPublicEnv, PUBLIC_ENV_GLOBAL } from './public-env';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('lit la configuration du navigateur même après un premier accès sans script', () => {
  vi.stubGlobal(PUBLIC_ENV_GLOBAL, undefined);
  getPublicEnv();

  vi.stubGlobal(PUBLIC_ENV_GLOBAL, { AXEPTIO_ID: 'consentement-runtime' });

  expect(getPublicEnv().AXEPTIO_ID).toBe('consentement-runtime');
});
