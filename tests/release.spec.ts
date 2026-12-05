import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Sesi 8: polish & rilis. Layar loading → menu, bahasa, kredit & pengaturan
 * (tombol Kembali selalu terlihat), serta photo mode dari awal sampai file PNG
 * resolusi tinggi tersimpan.
 */

interface PhotoInfo {
  active: boolean;
  yaw: number;
  pitch: number;
  distance: number;
  target: [number, number, number];
  camera: [number, number, number];
  bytes: number;
  canvas: [number, number];
}

const VOID = (page: Page) => page.evaluate(() => (window as any).__VOID__.state() as string);
const photo = (page: Page) => page.evaluate(() => (window as any).__VOID__.photo() as PhotoInfo);
const stage = (page: Page) => page.evaluate(() => (window as any).__VOID__.mission().stage as string);
const step = (page: Page, n: number, dt = 1 / 30) =>
  page.evaluate(
    ([count, d]) => {
      for (let i = 0; i < count; i++) (window as any).__VOID__.app.loop.step(d);
    },
    [n, dt] as const,
  );

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Lebar × tinggi dari header PNG (chunk IHDR). */
function pngSize(buf: Buffer): [number, number] {
  expect(buf.subarray(1, 4).toString('latin1')).toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test('loading → menu, bahasa, kredit & pengaturan rapi di layar pendek (Sesi 8)', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/?preset=low&nodetect');

  // Layar loading tampil dulu, progres naik sampai 100%, lalu menu.
  await expect(page.getByTestId('loading')).toBeVisible();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await expect(page.getByTestId('loading')).toHaveClass(/is-ready/);
  await expect(page.getByTestId('loading')).toBeHidden();
  // Spinner statis dari index.html dilepas setelah aplikasi jalan.
  await expect(page.locator('#boot')).toHaveCount(0);
  await expect(page.getByTestId('menu-play')).toBeVisible();

  // Bahasa: Inggris → seluruh UI berganti tanpa reload.
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('lang-en').click();
  await expect(page.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#settings-title')).toHaveText('Settings');
  // Panel lebih tinggi dari layar: footer "Kembali" tetap menempel di bawah.
  await expect(page.getByTestId('settings-back')).toBeInViewport();
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('menu-play')).toHaveText('Play');

  // Kredit (Inggris), lalu kembali.
  await page.getByTestId('menu-credits').click();
  await expect(page.getByTestId('credits')).toBeVisible();
  await expect(page.locator('#credits-title')).toHaveText('Credits');
  await expect(page.getByTestId('credits-list')).toContainText('Ship model');
  await expect(page.getByTestId('credits-list')).toContainText('Orbitron');
  await expect(page.getByTestId('credits-list')).toContainText('SIL Open Font License');
  await expect(page.getByTestId('credits-back')).toBeInViewport();
  await page.getByTestId('credits-back').click();
  await expect(page.getByTestId('credits')).toBeHidden();

  // Kembali ke Indonesia → kredit ikut berganti bahasa.
  await page.getByTestId('menu-settings').click();
  await page.getByTestId('lang-id').click();
  await expect(page.locator('#settings-title')).toHaveText('Pengaturan');
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('menu-play')).toHaveText('Main');
  await page.getByTestId('menu-credits').click();
  await expect(page.getByTestId('credits-list')).toContainText('Model pesawat');
  await page.getByTestId('credits-back').click();

  // Pilihan bahasa tersimpan setelah reload.
  await page.reload();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await expect(page.getByTestId('menu-play')).toHaveText('Main');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('photo mode: jeda → kamera bebas → simpan PNG resolusi tinggi → kembali terbang (Sesi 8)', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = trackErrors(page);
  await page.goto('/?preset=low&nodetect');
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await page.getByTestId('menu-play').click();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'game');
  await page.evaluate(() => (window as any).__VOID__.app.loop.stop());
  await step(page, 5);
  await page.getByTestId('briefing-skip').click();
  await step(page, 20);
  expect(await stage(page)).toBe('flight');
  await page.evaluate(() => (window as any).__VOID__.god(true));

  // ── Masuk lewat menu Jeda ───────────────────────────────────────────────
  await page.keyboard.press('Escape');
  await step(page, 3);
  await expect(page.getByTestId('pause')).toBeVisible();
  await expect(page.getByTestId('pause-photo')).toBeVisible();
  await page.getByTestId('pause-photo').click();
  await step(page, 3);
  await expect(page.getByTestId('photo')).toBeVisible();
  await expect(page.getByTestId('pause')).toBeHidden();
  await expect(page.locator('.hud')).toHaveClass(/is-hidden-by-photo/);
  let p = await photo(page);
  expect(p.active).toBe(true);
  const missionTime = await page.evaluate(() => (window as any).__VOID__.mission().time as number);

  // Orbit (seret) & zoom (roda): sudut dan jarak kamera berubah.
  await page.evaluate(() => (window as any).__VOID__.photoDrag(160, -60, 0));
  await step(page, 2);
  const orbit = await photo(page);
  expect(Math.abs(orbit.yaw - p.yaw)).toBeGreaterThan(0.2);
  expect(Math.abs(orbit.pitch - p.pitch)).toBeGreaterThan(0.05);
  await page.evaluate(() => (window as any).__VOID__.photoDrag(0, 0, -400));
  await step(page, 2);
  const zoom = await photo(page);
  expect(zoom.distance).toBeLessThan(orbit.distance);

  // WASD menggeser titik fokus; waktu dunia tetap beku.
  await page.keyboard.down('KeyW');
  await step(page, 10);
  await page.keyboard.up('KeyW');
  p = await photo(page);
  const moved = Math.hypot(p.target[0] - zoom.target[0], p.target[1] - zoom.target[1], p.target[2] - zoom.target[2]);
  expect(moved).toBeGreaterThan(0.5);
  expect(await page.evaluate(() => (window as any).__VOID__.mission().time as number)).toBe(missionTime);

  // ── Enter: render ulang di resolusi tinggi → unduh PNG ──────────────────
  const canvasBefore = p.canvas;
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await step(page, 4);
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^void-pilot-\d{8}-\d{6}\.png$/);
  const [w, h] = pngSize(readFileSync(await file.path()));
  expect(w).toBeGreaterThanOrEqual(canvasBefore[0] * 2);
  expect(h).toBeGreaterThanOrEqual(canvasBefore[1] * 2);
  expect(Math.max(w, h)).toBeLessThanOrEqual(3840 + 8);
  await expect(page.locator('.photo-toast')).toContainText(`${w}×${h}`);
  p = await photo(page);
  expect(p.bytes).toBeGreaterThan(100_000);
  // Resolusi kanvas kembali normal setelah memotret.
  expect(p.canvas).toEqual(canvasBefore);

  // ── Esc → kembali ke menu Jeda, lalu lanjut terbang ─────────────────────
  await page.keyboard.press('Escape');
  await step(page, 3);
  await expect(page.getByTestId('photo')).toBeHidden();
  await expect(page.getByTestId('pause')).toBeVisible();
  await expect(page.locator('.hud')).not.toHaveClass(/is-hidden-by-photo/);
  await page.getByTestId('pause-resume').click();
  await step(page, 10);
  await expect(page.getByTestId('pause')).toBeHidden();
  expect(await stage(page)).toBe('flight');
  expect(await page.evaluate(() => (window as any).__VOID__.mission().time as number)).toBeGreaterThan(missionTime);

  // ── Tombol F langsung dari kokpit ───────────────────────────────────────
  await step(page, 20);
  await page.keyboard.press('KeyF');
  await step(page, 3);
  expect((await photo(page)).active).toBe(true);
  await expect(page.getByTestId('photo')).toBeVisible();
  await page.keyboard.press('Escape');
  await step(page, 3);
  await expect(page.getByTestId('pause')).toBeVisible();
  expect(await VOID(page)).toBe('game');
  expect(errors, errors.join('\n')).toEqual([]);
});
