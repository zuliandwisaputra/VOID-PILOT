import { expect, test, type Page } from '@playwright/test';

/**
 * Sesi 7: VOID BENCH. Jalur kamera tetap 90 detik (3 segmen), metrik, rumus
 * skor dengan faktor preset, riwayat 10 run, simpan sebagai gambar, deteksi
 * preset otomatis, dan konsistensi skor antar run (selisih < 5%).
 */

interface FrameSummary {
  frames: number;
  avgFps: number;
  low1Fps: number;
  minFps: number;
  avgMs: number;
}
interface BenchInfo {
  phase: string;
  time: number;
  segment: number;
  shot: number;
  frames: number;
  removed: number;
  shareBytes: number;
  score: number;
  overall: FrameSummary | null;
  segments: FrameSummary[] | null;
  history: { score: number; preset: string }[];
  detect: { progress: number; testing: string; result: string | null };
}

const bench = (page: Page) => page.evaluate(() => (window as any).__VOID__.bench() as BenchInfo);
const step = (page: Page, n: number, dt = 1 / 30) =>
  page.evaluate(
    ([count, d]) => {
      for (let i = 0; i < count; i++) (window as any).__VOID__.app.loop.step(d);
      return (window as any).__VOID__.bench() as BenchInfo;
    },
    [n, dt] as const,
  );
const stepUntil = async (page: Page, phase: string, dt = 0.1, limit = 400) => {
  let b = await bench(page);
  for (let i = 0; i < limit && b.phase !== phase; i++) b = await step(page, 1, dt);
  return b;
};

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('VOID BENCH: pembuka → 3 segmen → skor → riwayat → simpan gambar → ulangi (Sesi 7)', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await page.goto('/?preset=low');
  await page.evaluate(() => localStorage.removeItem('voidpilot.bench.v1'));
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });

  // ── Layar pembuka ───────────────────────────────────────────────────────
  await page.getByTestId('menu-bench').click();
  await expect(page.getByTestId('bench-intro')).toBeVisible();
  await expect(page.getByTestId('bench-intro')).toContainText('VOID BENCH');
  await expect(page.getByTestId('bench-preset-low')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('bench-preset-insane')).toBeVisible();
  await page.evaluate(() => (window as any).__VOID__.app.loop.stop());

  // Jalur tetap: pose di waktu yang sama selalu identik.
  const poseA = await page.evaluate(() => [(window as any).__VOID__.benchPose(12.3), (window as any).__VOID__.benchPose(71.9)]);
  const poseB = await page.evaluate(() => [(window as any).__VOID__.benchPose(12.3), (window as any).__VOID__.benchPose(71.9)]);
  expect(poseB).toEqual(poseA);
  expect(poseA[0].segment).toBe(0);
  expect(poseA[1].segment).toBe(2);
  expect(poseA[1].r).toBeLessThan(1.5);

  // ── Esc saat pemanasan membatalkan run ──────────────────────────────────
  await page.getByTestId('bench-start').click();
  let b = await step(page, 2, 0.1);
  expect(b.phase).toBe('warmup');
  await expect(page.getByTestId('bench-run')).toBeVisible();
  await page.keyboard.press('Escape');
  b = await step(page, 1, 0.1);
  expect(b.phase).toBe('intro');
  await expect(page.getByTestId('bench-intro')).toBeVisible();

  // ── Run dipercepat (jalur sama, frame lebih sedikit) ────────────────────
  await page.evaluate(() => ((window as any).__VOID__.app.benchScene.speed = 30));
  await page.getByTestId('bench-start').click();
  b = await stepUntil(page, 'run');
  expect(b.time).toBeLessThan(4);
  const segmentsSeen = new Set<number>();
  let shot = false;
  for (let i = 0; i < 60 && b.phase === 'run'; i++) {
    b = await step(page, 1, 0.1);
    if (b.phase !== 'run') break;
    segmentsSeen.add(b.segment);
    if (b.segment === 1 && !shot) {
      shot = true;
      await page.screenshot({ path: 'test-results/bench-lensing.png' });
    }
  }
  expect([...segmentsSeen].sort()).toEqual([0, 1, 2]);
  expect(b.phase).toBe('results');

  // ── Hasil: skor sesuai rumus PRD × faktor Low 0,5 ───────────────────────
  await expect(page.getByTestId('bench-results')).toBeVisible();
  b = await step(page, 40, 0.1);
  const o = b.overall!;
  expect(o.frames).toBeGreaterThan(20);
  expect(b.score).toBe(Math.round((0.7 * o.avgFps + 0.3 * o.low1Fps) * 100 * 0.5));
  expect(b.segments).toHaveLength(3);
  for (const s of b.segments!) expect(s.frames).toBeGreaterThan(0);
  const shown = Number((await page.getByTestId('bench-score').textContent())!.replace(/\D/g, ''));
  expect(shown).toBe(b.score);
  await expect(page.getByTestId('bench-metrics')).toContainText('FPS');
  await expect(page.getByTestId('bench-history').locator('li')).toHaveCount(1);
  // Grafik frametime tergambar (ada piksel tidak transparan).
  const painted = await page.getByTestId('bench-graph').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });
  expect(painted).toBeGreaterThan(1000);
  await page.screenshot({ path: 'test-results/bench-results.png' });

  // ── Simpan sebagai gambar → file PNG terunduh ───────────────────────────
  const download = page.waitForEvent('download');
  await page.getByTestId('bench-save').click();
  await step(page, 2, 1 / 30);
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^void-bench-\d+-low\.png$/);
  await expect.poll(async () => (await bench(page)).shareBytes).toBeGreaterThan(50_000);

  // ── Ulangi → run identik (dt tetap) → skor sama, riwayat bertambah ─────
  const first = b.score;
  await page.getByTestId('bench-again').click();
  b = await stepUntil(page, 'results');
  expect(b.score).toBe(first);
  expect(b.history).toHaveLength(2);

  // ── Menu ────────────────────────────────────────────────────────────────
  await page.getByTestId('bench-menu').click();
  await step(page, 2);
  expect(await page.evaluate(() => (window as any).__VOID__.state())).toBe('menu');
  await page.evaluate(() => (window as any).__VOID__.resume());
  expect(errors, errors.join('\n')).toEqual([]);
});

test('VOID BENCH konsisten: 3 run 90 detik berturut-turut, selisih skor < 5% (Sesi 7)', async ({ page }) => {
  // Kriteria PRD Sesi 7, dengan loop sungguhan (requestAnimationFrame) dan durasi penuh: sampel 1% low
  // terlalu kecil kalau jalurnya dipercepat.
  test.setTimeout(900_000);
  const errors = collectErrors(page);
  await page.goto('/?preset=low');
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 120_000 });
  await page.evaluate(() => (window as any).__VOID__.benchStart(1));
  const scores: number[] = [];
  for (let r = 0; r < 3; r++) {
    await page.waitForFunction(() => (window as any).__VOID__.bench().phase === 'results', null, { timeout: 240_000, polling: 1000 });
    scores.push((await bench(page)).score);
    if (r < 2) await page.getByTestId('bench-again').click();
  }
  const spread = (Math.max(...scores) - Math.min(...scores)) / Math.max(...scores);
  console.log(`skor: ${scores.join(', ')} · selisih ${(spread * 100).toFixed(2)}%`);
  expect(Math.min(...scores)).toBeGreaterThan(0);
  expect(spread).toBeLessThan(0.05);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('deteksi preset otomatis saat pertama dibuka & dari Pengaturan (Sesi 7)', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  // Pertama kali dibuka (tanpa ?preset): kalibrasi 5 detik lalu menu.
  await page.goto('/');
  await expect(page.getByTestId('calibration')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 240_000, polling: 500 });
  const result = await page.evaluate(() => {
    const v = (window as any).__VOID__;
    return { preset: v.preset(), detect: v.bench().detect, settings: JSON.parse(localStorage.getItem('voidpilot.settings.v1') ?? '{}') };
  });
  expect(['low', 'medium', 'high', 'ultra']).toContain(result.preset);
  expect(result.detect.result).toBe(result.preset);
  expect(result.settings.autoDetectDone).toBe(true);
  expect(result.settings.presetAuto).toBe(true);
  await expect(page.getByTestId('menu-play')).toBeVisible();

  // Dibuka lagi: tidak mengkalibrasi ulang.
  await page.reload();
  await page.waitForFunction(() => (window as any).__VOID__?.state() === 'menu', null, { timeout: 180_000 });
  expect(await page.evaluate(() => (window as any).__VOID__.bench().phase)).not.toBe('detect');

  // Dari Pengaturan: tombol deteksi ulang → kalibrasi → kembali ke Pengaturan.
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('settings-autodetect').click();
  await page.waitForFunction(() => (window as any).__VOID__.state() === 'benchmark', null, { timeout: 30_000 });
  await expect(page.getByTestId('calibration')).toBeVisible();
  await page.waitForFunction(() => (window as any).__VOID__.state() === 'menu', null, { timeout: 240_000, polling: 500 });
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('calibration')).toBeHidden();
  await expect(page.getByTestId(`preset-${await page.evaluate(() => (window as any).__VOID__.preset())}`)).toHaveAttribute('aria-pressed', 'true');
  expect(errors, errors.join('\n')).toEqual([]);
});
