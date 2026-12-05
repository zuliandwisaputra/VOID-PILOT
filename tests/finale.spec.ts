import { expect, test, type Page } from '@playwright/test';

/**
 * Sesi 6: finale & audio. Selesai jika bisa bermain dari Fase 3 sampai
 * sinematik event horizon dan layar hasil, audio berjalan, skor terbaik
 * tersimpan, dan "Main lagi" kembali ke briefing tanpa error console.
 */

interface MissionInfo {
  stage: string;
  phase: number;
  distanceRs: number;
  hull: number;
  time: number;
  realTime: number;
  dilation: number;
  closestRs: number;
  horizonTime: number;
  shot: number;
  whiteout: number;
  uplink: number;
  wreck: boolean;
}

const mission = (page: Page) => page.evaluate(() => (window as any).__VOID__.mission() as MissionInfo);
const step = (page: Page, n: number, dt = 1 / 30) =>
  page.evaluate(
    ([count, d]) => {
      for (let i = 0; i < count; i++) (window as any).__VOID__.app.loop.step(d);
      return (window as any).__VOID__.mission() as MissionInfo;
    },
    [n, dt] as const,
  );

test('finale: Fase 3 → sinematik event horizon → layar hasil → main lagi (Sesi 6)', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/?preset=low');
  await page.evaluate(() => localStorage.removeItem('voidpilot.best.v1'));
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });

  // Interaksi pertama membuka AudioContext (aturan autoplay browser).
  expect(await page.evaluate(() => (window as any).__VOID__.audio().state)).toBe('locked');
  await page.getByTestId('menu-play').click();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'game');
  await page.waitForFunction(() => (window as any).__VOID__.audio().state === 'running');
  await page.evaluate(() => (window as any).__VOID__.app.loop.stop());
  await page.getByTestId('briefing-skip').click();
  await step(page, 2);

  // ── Fase 3: dilatasi waktu, kendali melemah ─────────────────────────────
  await page.evaluate(() => {
    const v = (window as any).__VOID__;
    v.god(true);
    v.teleport(8);
  });
  let m = await step(page, 10);
  expect(m.stage).toBe('flight');
  expect(m.phase).toBe(3);
  expect(m.dilation).toBeLessThan(0.95);
  await expect(page.getByTestId('hud-phase')).toContainText(/Fase 3/i);
  const fx3 = await page.evaluate(() => (window as any).__VOID__.screenFx());
  expect(fx3.ca).toBeGreaterThan(0);

  // ── Masuk jarak sinematik → kamera diambil alih ─────────────────────────
  await page.evaluate(() => (window as any).__VOID__.teleport(3.2));
  m = await step(page, 3);
  expect(m.stage).toBe('horizon');
  await expect(page.getByTestId('hud')).toHaveClass(/cinematic/);
  await step(page, 30);
  await expect(page.getByTestId('cine-caption')).not.toBeEmpty();

  // Shot A → B: pesawat mendekati horizon, waktu melambat drastis.
  const d0 = (await mission(page)).distanceRs;
  m = await step(page, 50, 0.1);
  expect(m.shot).toBe(1);
  expect(m.distanceRs).toBeLessThan(d0);
  expect(m.dilation).toBeLessThan(0.3);
  expect(m.uplink).toBeGreaterThan(0.4);
  const fxB = await page.evaluate(() => (window as any).__VOID__.screenFx());
  expect(fxB.redshift).toBeGreaterThan(0.8);
  expect(fxB.ca).toBeGreaterThan(0.6);
  await page.screenshot({ path: 'test-results/horizon-b.png' });

  // Lewati ke cahaya terakhir (Spasi) → layar memutih.
  await page.keyboard.press('Space');
  m = await step(page, 1);
  expect(m.shot).toBe(2);
  expect(m.uplink).toBe(1);
  m = await step(page, 25, 0.1);
  expect(m.whiteout).toBeGreaterThan(0.5);
  expect(m.time).toBeLessThan(m.realTime);
  expect(m.closestRs).toBeLessThan(1.05);

  // ── Layar hasil ─────────────────────────────────────────────────────────
  m = await step(page, 20, 0.1);
  expect(m.stage).toBe('complete');
  await expect(page.getByTestId('results')).toBeVisible();
  await expect(page.getByTestId('hud')).toBeHidden();
  await step(page, 40, 0.1);
  const score = Number((await page.getByTestId('results-score').textContent())!.replace(/\D/g, ''));
  expect(score).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__VOID__.best())).toBe(score);
  await expect(page.getByTestId('results-best')).toBeVisible();
  await expect(page.getByTestId('results-fps')).not.toContainText('—');
  const fxR = await page.evaluate(() => (window as any).__VOID__.screenFx());
  expect(fxR.whiteout).toBeLessThan(0.05);
  await page.screenshot({ path: 'test-results/results.png' });

  // ── Audio berjalan & tombol M membisukan ────────────────────────────────
  const audio = await page.evaluate(() => (window as any).__VOID__.audio());
  expect(audio.state).toBe('running');
  expect(audio.muted).toBe(false);

  // ── Main lagi → briefing, pesawat utuh ──────────────────────────────────
  await page.getByTestId('results-again').click();
  m = await step(page, 2);
  await expect(page.getByTestId('results')).toBeHidden();
  expect(m.stage).toBe('briefing');
  expect(m.hull).toBe(1);
  expect(m.wreck).toBe(false);
  const fxA = await page.evaluate(() => (window as any).__VOID__.screenFx());
  expect(fxA.whiteout).toBe(0);
  await page.keyboard.press('Enter');
  m = await step(page, 2);
  expect(m.stage).toBe('flight');
  await page.keyboard.press('KeyM');
  await step(page, 1);
  expect(await page.evaluate(() => (window as any).__VOID__.audio().muted)).toBe(true);
  await page.keyboard.press('KeyM');
  await step(page, 1);
  expect(await page.evaluate(() => (window as any).__VOID__.audio().muted)).toBe(false);

  await page.evaluate(() => (window as any).__VOID__.resume());
  expect(errors, errors.join('\n')).toEqual([]);
});

test('kehancuran: hull habis → pesawat pecah berkeping & ledakan susulan (Sesi 6)', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?preset=low');
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await page.getByTestId('menu-play').click();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'game');
  await page.evaluate(() => {
    const v = (window as any).__VOID__;
    v.app.loop.stop();
    v.app.gameScene.startFlight();
    v.teleport(50);
  });
  await step(page, 3);
  await page.evaluate(() => (window as any).__VOID__.setHull(0.05));
  expect(await page.evaluate(() => (window as any).__VOID__.ram(14, 90))).toBe(true);
  let m = await step(page, 40);
  expect(['dying', 'failed']).toContain(m.stage);
  expect(m.wreck).toBe(true);
  m = await step(page, 90);
  expect(m.stage).toBe('failed');
  await page.getByTestId('failed-retry').click();
  m = await step(page, 2);
  expect(m.wreck).toBe(false);
  expect(errors, errors.join('\n')).toEqual([]);
});
