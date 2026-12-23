import { expect } from '@playwright/test';
import type { PublicEnv } from '@tet/api/public-env';
import { gunzipSync } from 'node:zlib';
import { test } from 'tests/main.fixture';

test("une page qui demande une reconnexion n'affiche pas de rapport de crash", async ({
  collectivites,
  page,
}) => {
  await collectivites.addCollectiviteAndUser({
    userArgs: { autoLogin: true },
  });
  await page.route('**/trpc/throwError*', (route) =>
    route.fulfill({
      status: 401,
      json: {
        error: {
          code: -32001,
          message: 'Not authenticated',
          data: { code: 'UNAUTHORIZED', errorKey: 'AUTHENTICATION_REQUIRED' },
        },
      },
    })
  );
  await page.goto('/tests/trpc-error');
  await expect(
    page.getByTestId('auth.page-reconnexion.se-connecter')
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Recharger la page' })
  ).toBeVisible();
  await expect(page.getByTestId('auth.reconnexion')).toHaveCount(0);
  await expect(
    page.getByText('Erreur lors du chargement de la page !')
  ).toHaveCount(0);
});

test("l'erreur affichée transmet son contexte et son identifiant à PostHog", async ({
  collectivites,
  page,
}) => {
  const events: { event: string; properties: Record<string, unknown> }[] = [];
  await page.route('**/posthog-e2e/**', (route) =>
    route.request().url().endsWith('/config.js')
      ? route.fulfill({
          contentType: 'application/javascript',
          body: 'window._POSTHOG_REMOTE_CONFIG = { phc_e2e: { config: { hasFeatureFlags: false } } };',
        })
      : route.fulfill({ json: { hasFeatureFlags: false } })
  );
  // Intercepter le vrai transport du SDK, sans envoyer d'événement à PostHog.
  await page.route(/\/(?:i\/v0\/e|e)\/?(?:\?|$)/, async (route) => {
    const body = route.request().postDataBuffer();
    if (body) {
      const text =
        body[0] === 0x1f && body[1] === 0x8b
          ? gunzipSync(body).toString()
          : body.toString();
      const json = text.startsWith('data=')
        ? Buffer.from(
            new URLSearchParams(text).get('data') ?? '',
            'base64'
          ).toString()
        : text;
      const payload = JSON.parse(json);
      events.push(
        ...(Array.isArray(payload) ? payload : payload.batch ?? [payload])
      );
    }
    await route.fulfill({ json: { status: 1 } });
  });
  await page.addInitScript(() => {
    // Le SDK ignore les événements WebDriver et le marqueur HeadlessChrome
    // des Client Hints. Le user-agent Playwright émule déjà Chrome standard.
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
    let publicEnv: PublicEnv;
    // La CI n'a pas de clé PostHog. Fournir une clé synthétique à l'init de
    // secours, tout en conservant le véritable contexte runtime de l'app.
    Object.defineProperty(window, '__TET_PUBLIC_ENV__', {
      get: () => publicEnv,
      set: (value: PublicEnv) => {
        publicEnv = {
          ...value,
          POSTHOG_KEY: 'phc_e2e',
          POSTHOG_HOST: `${window.location.origin}/posthog-e2e`,
        };
      },
    });
  });
  // Utiliser la page de test existante avec une réponse tRPC contrôlée.
  // `errorKey` est injecté : ce test vérifie sa transmission côté client,
  // pas sa production par le backend (le vrai `throwError` n'en fournit pas).
  await page.route('**/trpc/throwError*', (route) =>
    route.fulfill({
      status: 500,
      json: {
        error: {
          code: -32603,
          message: 'Erreur contrôlée e2e',
          data: {
            code: 'INTERNAL_SERVER_ERROR',
            httpStatus: 500,
            path: 'throwError',
            errorKey: 'E2E_ERROR',
          },
        },
      },
    })
  );
  await collectivites.addCollectiviteAndUser({
    userArgs: { autoLogin: true },
  });

  await page.goto('/tests/trpc-error?token=e2e-secret');

  await expect(
    page.getByText('Erreur lors du chargement de la page !', { exact: true })
  ).toBeVisible();
  const capturedError = () =>
    events.find(
      (event) =>
        event.event === '$exception' &&
        event.properties.trpc_path === 'throwError'
    )?.properties;
  const runtime = await page.evaluate(() => window.__TET_PUBLIC_ENV__);
  await expect.poll(capturedError).toMatchObject({
    environment: runtime?.ENV_NAME || 'unknown',
    service: 'app',
    version:
      runtime?.APPLICATION_VERSION || runtime?.GIT_SHORT_HASH || 'unknown',
    trpc_code: 'INTERNAL_SERVER_ERROR',
    error_key: 'E2E_ERROR',
    crash_id: expect.any(String),
  });
  const properties = capturedError();
  if (!properties) {
    throw new Error('Exception PostHog non reçue');
  }
  await expect(
    page.getByText(String(properties.crash_id), { exact: false })
  ).toBeVisible();
  expect(properties.$current_url).not.toContain('e2e-secret');
});
