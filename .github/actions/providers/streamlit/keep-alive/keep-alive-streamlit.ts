import { chromium, expect, type FrameLocator, type Page } from '@playwright/test';
import { STREAMLIT_IMPACT_IFRAME_SRC } from '../../../../../apps/site/app/impact/streamlit.utils.ts';
import { STREAMLIT_STATS_IFRAME_SRC } from '../../../../../apps/site/app/stats/streamlit.utils.ts';

const LOAD_TIMEOUT_MS = 180_000;

/** Mirrors Streamlit's own e2e `wait_for_app_loaded` / `wait_for_app_run` checks. */
async function waitForStreamlitReady(
  frame: FrameLocator,
  timeout = LOAD_TIMEOUT_MS,
) {
  await frame.locator('[data-testid="stAppViewContainer"]').waitFor({
    state: 'attached',
    timeout,
  });

  const connectedApp = frame
    .locator('[data-testid="stApp"][data-test-connection-state="CONNECTED"]')
    .or(
      frame.locator(
        '[data-testid="stApp"][data-test-connection-state="STATIC_CONNECTED"]',
      ),
    );
  await connectedApp.waitFor({ state: 'attached', timeout });

  await frame
    .locator('[data-testid="stApp"][data-test-script-state="notRunning"]')
    .waitFor({ state: 'attached', timeout });

  await expect(frame.getByTestId('stSkeleton')).toHaveCount(0, { timeout });
}

async function keepAliveStreamlit(page: Page, iframeSrc: string, label: string) {
  await page.goto(iframeSrc, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });

  const frame = page.frameLocator('iframe[title="streamlitApp"]');
  // The sleep screen is served by the Community Cloud shell, outside the app
  // iframe; also look inside it in case the layout changes. Playwright cannot
  // combine locators across frames with or(), hence the separate locators.
  const wakeButtonName = { name: /get this app back up/i };
  const wakeButtons = [
    page.getByRole('button', wakeButtonName),
    frame.getByRole('button', wakeButtonName),
  ];
  const appView = frame.locator('[data-testid="stAppViewContainer"]');

  // isVisible() does not wait: right after domcontentloaded the page is still
  // empty, so wait for either the sleep screen or the app before deciding.
  await Promise.any(
    [...wakeButtons, appView].map((locator) =>
      locator.waitFor({ timeout: LOAD_TIMEOUT_MS }),
    ),
  );

  for (const wakeButton of wakeButtons) {
    if (await wakeButton.isVisible()) {
      console.log(`[${label}] App asleep — clicking wake button`);
      await wakeButton.click();
      await wakeButton.waitFor({ state: 'hidden', timeout: LOAD_TIMEOUT_MS });
    }
  }

  await waitForStreamlitReady(frame);
  console.log(`[${label}] App ready`);
}

const browser = await chromium.launch();
const page = await browser.newPage();

try {
  await keepAliveStreamlit(page, STREAMLIT_STATS_IFRAME_SRC, 'stats');
  await keepAliveStreamlit(page, STREAMLIT_IMPACT_IFRAME_SRC, 'impact');
} finally {
  await browser.close();
}
