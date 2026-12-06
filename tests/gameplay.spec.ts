import { expect, test, type Page } from '@playwright/test';

/**
 * Sesi 4: sabuk asteroid & gameplay. Selesai jika bisa bermain dari Fase 1
 * sampai Fase 2, dan bisa kalah saat hull habis.
 */

interface MissionInfo {
  stage: string;
  phase: number;
  distanceRs: number;
  hull: number;
  energy: number;
  dataTB: number;
  cells: number;
  collisions: number;
  time: number;
  gravity: number;
  asteroids: { layers: number[]; boxes: number[]; drawn: number };
}

const mission = (page: Page) => page.evaluate(() => (window as any).__VOID__.mission() as MissionInfo);
const step = (page: Page, n: number, dt = 1 / 30) =>
  page.evaluate(
    ([count, d]) => {
      for (let i = 0; i < count; i++) (window as any).__VOID__.app.loop.step(d);
    },
    [n, dt] as const,
  );

test('misi: briefing → Fase 1 → sel energi → Fase 2 → tabrakan → Misi Gagal → ulangi (Sesi 4)', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/?preset=low');
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await page.getByTestId('menu-play').click();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'game');
  await page.evaluate(() => (window as any).__VOID__.app.loop.stop());

  // ── Briefing: teks diketik, lalu dilewati ───────────────────────────────
  await expect(page.getByTestId('briefing')).toBeVisible();
  await step(page, 60);
  expect((await mission(page)).stage).toBe('briefing');
  await expect(page.getByTestId('briefing')).toContainText('2187');
  await page.getByTestId('briefing-skip').click();
  await step(page, 2);
  await expect(page.getByTestId('briefing')).toBeHidden();
  let m = await mission(page);
  expect(m.stage).toBe('flight');
  expect(m.phase).toBe(1);
  expect(m.hull).toBe(1);
  await expect(page.getByTestId('hud-status')).toBeVisible();
  await expect(page.getByTestId('hud-distance')).toContainText('Rs');
  await expect(page.getByTestId('hud-phase')).toContainText(/Fase 1/i);

  // Asteroid terlihat & lapisan dibuat sesuai preset Low (800 asteroid).
  await step(page, 10);
  m = await mission(page);
  expect(m.asteroids.layers[0] + m.asteroids.layers[1]).toBeGreaterThanOrEqual(780);
  expect(m.asteroids.drawn).toBeGreaterThan(0);

  // ── Sel energi: terbang menembusnya → data bertambah ────────────────────
  await page.evaluate(() => (window as any).__VOID__.god(true));
  await page.evaluate(() => (window as any).__VOID__.seekCell(120));
  await step(page, 45);
  m = await mission(page);
  expect(m.cells).toBe(1);
  expect(m.dataTB).toBeGreaterThan(0);
  await expect(page.getByTestId('hud-status')).toContainText('1 / 36');

  // ── Gravitasi menguat & masuk Fase 2 (< 34 Rs) ──────────────────────────
  await page.evaluate(() => (window as any).__VOID__.teleport(40));
  await step(page, 5);
  m = await mission(page);
  expect(m.phase).toBe(1);
  const g1 = m.gravity;
  await page.evaluate(() => (window as any).__VOID__.teleport(32));
  await step(page, 5);
  m = await mission(page);
  expect(m.phase).toBe(2);
  expect(m.gravity).toBeGreaterThan(g1);
  await expect(page.getByTestId('hud-phase')).toContainText(/Fase 2/i);
  await expect(page.getByTestId('phase-banner')).toHaveClass(/show/);
  await page.screenshot({ path: 'test-results/phase2.png' });

  // ── Tabrakan sungguhan dengan asteroid → hull habis → ledakan → Misi Gagal ──
  await page.evaluate(() => {
    const v = (window as any).__VOID__;
    v.god(false);
    v.teleport(50);
  });
  await step(page, 3);
  await page.evaluate(() => (window as any).__VOID__.setHull(0.05));
  const aimed = await page.evaluate(() => (window as any).__VOID__.ram(14, 90));
  expect(aimed).toBe(true);
  await step(page, 40);
  m = await mission(page);
  expect(m.collisions).toBeGreaterThanOrEqual(1);
  expect(['dying', 'failed']).toContain(m.stage);
  expect(m.hull).toBe(0);
  await step(page, 90);
  await expect(page.getByTestId('failed')).toBeVisible();
  expect((await mission(page)).stage).toBe('failed');
  await page.screenshot({ path: 'test-results/failed.png' });

  // ── Ulangi → kembali ke briefing (PRD), hull penuh ──────────────────────
  await page.getByTestId('failed-retry').click();
  await step(page, 2);
  await expect(page.getByTestId('failed')).toBeHidden();
  m = await mission(page);
  expect(m.stage).toBe('briefing');
  expect(m.hull).toBe(1);
  expect(m.cells).toBe(0);

  // ── Menu dari layar gagal ───────────────────────────────────────────────
  await page.keyboard.press('Enter');
  await step(page, 2);
  expect((await mission(page)).stage).toBe('flight');
  await page.evaluate(() => {
    const v = (window as any).__VOID__;
    v.teleport(50);
  });
  await step(page, 3);
  await page.evaluate(() => (window as any).__VOID__.setHull(0.05));
  expect(await page.evaluate(() => (window as any).__VOID__.ram(14, 90))).toBe(true);
  await step(page, 130);
  await expect(page.getByTestId('failed')).toBeVisible();
  await page.getByTestId('failed-menu').click();
  await step(page, 2);
  expect(await page.evaluate(() => (window as any).__VOID__.state())).toBe('menu');
  await page.evaluate(() => (window as any).__VOID__.resume());
  expect(errors, errors.join('\n')).toEqual([]);
});
