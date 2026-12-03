import { expect, test } from '@playwright/test';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

test('Next charge la configuration de build avec PostHog activé', async () => {
  const workspace = resolve(__dirname, '../../..');
  const fixture = test.info().outputPath('next-app');
  await mkdir(join(fixture, 'app'), { recursive: true });

  try {
    await Promise.all([
      copyFile(
        join(workspace, 'apps/app/next.config.ts'),
        join(fixture, 'next.config.ts')
      ),
      symlink(
        join(workspace, 'node_modules'),
        join(fixture, 'node_modules'),
        'dir'
      ),
      writeFile(join(fixture, 'package.json'), '{"private":true}'),
      writeFile(join(fixture, 'tsconfig.app.json'), '{}'),
      writeFile(
        join(fixture, 'app/page.tsx'),
        'export default function Page() { return null; }'
      ),
    ]);

    // typegen charge la phase de build sans compiler ni téléverser les source maps.
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [require.resolve('next/dist/bin/next'), 'typegen', fixture],
      {
        cwd: workspace,
        env: {
          ...process.env,
          POSTHOG_API_KEY: 'phx_e2e_fake',
          POSTHOG_PROJECT_ID: '1',
          POSTHOG_HOST: 'http://127.0.0.1:1',
          NEXT_TELEMETRY_DISABLED: '1',
        },
        timeout: 15_000,
      }
    );

    expect(stdout).toContain('Types generated successfully');
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test.describe('Version de déploiement au runtime', () => {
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
});
