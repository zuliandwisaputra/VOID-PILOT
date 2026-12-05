import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/** Kumpulkan error console & error halaman selama tes. */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function waitForState(page: Page, state: string): Promise<void> {
  await page.waitForFunction((s) => (window as unknown as { __VOID__?: { state(): string } }).__VOID__?.state() === s, state, {
    timeout: 120_000,
  });
}

test('halaman terbuka, menu & FPS tampil, tanpa error console', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/?preset=low');
  await waitForState(page, 'menu');
  await expect(page.getByTestId('menu-play')).toBeVisible();
  await expect(page.getByTestId('fps')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/menu.png' });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('preset bisa diganti lewat Pengaturan dan GUI debug', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/?debug&preset=low');
  await waitForState(page, 'menu');
  await expect(page.getByTestId('debug-gui')).toBeVisible();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('gpu-name')).not.toBeEmpty();
  await page.getByTestId('preset-high').click();
  expect(await page.evaluate(() => (window as unknown as { __VOID__: { preset(): string } }).__VOID__.preset())).toBe('high');
  await page.getByTestId('preset-low').click();
  expect(await page.evaluate(() => (window as unknown as { __VOID__: { preset(): string } }).__VOID__.preset())).toBe('low');
  await page.getByTestId('settings-back').click();
  expect(errors, errors.join('\n')).toEqual([]);
});
