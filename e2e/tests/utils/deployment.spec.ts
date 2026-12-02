import { expect, test } from '@playwright/test';

test.skip(
  (!process.env.CI || process.env.CI === 'false') &&
    process.env.E2E_APP_MODE === 'development',
  "L'identifiant de déploiement est désactivé sur le serveur de développement."
);

test("la navigation utilise l'identifiant de déploiement fourni par le serveur", async ({
  page,
}) => {
  const navigationDeploymentIds: (string | undefined)[] = [];
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname === '/login' &&
      request.headers().rsc === '1'
    ) {
      navigationDeploymentIds.push(request.headers()['x-deployment-id']);
    }
  });
  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  if (!response) {
    throw new Error('Réponse HTML absente');
  }
  const html = await response.text();
  const deploymentId = html.match(/data-dpl-id="([^"]+)"/)?.[1];
  expect(deploymentId).toBeTruthy();
  expect(deploymentId).not.toBe('runtime');

  await page
    .locator('header')
    .getByRole('link', { name: 'Se connecter' })
    .click();

  await expect.poll(() => navigationDeploymentIds).toContain(deploymentId);
  await expect(page).toHaveURL(/\/login/);
});
