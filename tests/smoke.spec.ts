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

interface ShipInfo {
  speed: number;
  targetSpeed: number;
  boost: number;
  energy: number;
  forward: [number, number, number];
  up: [number, number, number];
  camera: string;
  fov: number;
  model: string;
  triangles: number;
}

test('pesawat bisa diterbangkan dengan semua kontrol (Sesi 3)', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/?preset=low');
  await waitForState(page, 'menu');
  await page.getByTestId('menu-play').click();
  await waitForState(page, 'game');
  await expect(page.getByTestId('hud')).toBeVisible();
  // Misi dimulai dengan briefing; Enter melewatinya.
  await expect(page.getByTestId('briefing')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('briefing')).toBeHidden();
  await expect(page.getByTestId('hud-speed')).toBeVisible();

  // Loop dihentikan lalu frame dijalankan manual (dt tetap) supaya tes deterministik
  // walaupun rendering software (SwiftShader) lambat. Mode kebal: asteroid tidak
  // mengganggu pengecekan kontrol.
  await page.evaluate(() => {
    (window as any).__VOID__.app.loop.stop();
    (window as any).__VOID__.god(true);
  });
  const step = (n: number) =>
    page.evaluate((count) => {
      for (let i = 0; i < count; i++) (window as any).__VOID__.app.loop.step(1 / 60);
    }, n);
  const ship = () => page.evaluate(() => (window as any).__VOID__.ship() as ShipInfo);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  const s0 = await ship();
  expect(s0.speed).toBeGreaterThan(100);
  // Model Blender (GLB + Draco) termuat, bukan placeholder, dan di bawah batas segitiga.
  expect(s0.model).toBe('ship-gltf');
  expect(s0.triangles).toBeGreaterThan(20_000);
  expect(s0.triangles).toBeLessThanOrEqual(60_000);

  // W = gas
  await page.keyboard.down('KeyW');
  await step(30);
  await page.keyboard.up('KeyW');
  const s1 = await ship();
  expect(s1.targetSpeed).toBeGreaterThan(s0.targetSpeed + 30);

  // S = rem
  await page.keyboard.down('KeyS');
  await step(60);
  await page.keyboard.up('KeyS');
  const s2 = await ship();
  expect(s2.targetSpeed).toBeLessThan(s1.targetSpeed - 60);

  // Mouse ke kanan & atas = belok kanan, hidung naik
  await page.evaluate(() => {
    const v = (window as any).__VOID__;
    for (let i = 0; i < 30; i++) {
      v.mouse(12, -6);
      v.app.loop.step(1 / 60);
    }
  });
  await step(20);
  const s3 = await ship();
  expect(dot(s3.forward, s2.forward)).toBeLessThan(0.995);
  expect(s3.forward[0]).toBeGreaterThan(s2.forward[0]);
  expect(s3.forward[1]).toBeGreaterThan(s2.forward[1]);

  // A = roll kiri (vektor atas condong ke kiri pesawat)
  await page.keyboard.down('KeyA');
  await step(30);
  await page.keyboard.up('KeyA');
  const s4 = await ship();
  expect(dot(s4.up, s3.up)).toBeLessThan(0.99);

  // D = roll kanan (kembali)
  await page.keyboard.down('KeyD');
  await step(30);
  await page.keyboard.up('KeyD');
  const s5 = await ship();
  expect(dot(s5.up, s3.up)).toBeGreaterThan(dot(s4.up, s3.up));

  // Shift = boost (energi terpakai, FOV melebar)
  await page.keyboard.down('ShiftLeft');
  await step(60);
  const s6 = await ship();
  await page.keyboard.up('ShiftLeft');
  expect(s6.boost).toBeGreaterThan(0.5);
  expect(s6.energy).toBeLessThan(1);
  expect(s6.fov).toBeGreaterThan(64);
  await page.screenshot({ path: 'test-results/flight-boost.png' });

  // C = ganti kamera: belakang → kokpit → sinematik → belakang
  for (const expected of ['cockpit', 'cinematic', 'chase']) {
    await page.keyboard.press('KeyC');
    await step(2);
    expect((await ship()).camera).toBe(expected);
  }

  // Esc = jeda, lalu lanjutkan
  await step(30);
  await page.keyboard.press('Escape');
  await step(2);
  await expect(page.getByTestId('pause')).toBeVisible();
  const frozen = await ship();
  await step(20);
  expect((await ship()).speed).toBeCloseTo(frozen.speed, 3);
  await page.getByTestId('pause-resume').click();
  await step(2);
  await expect(page.getByTestId('pause')).toBeHidden();

  // Jeda lagi → kembali ke menu
  await step(30);
  await page.keyboard.press('Escape');
  await step(2);
  await expect(page.getByTestId('pause')).toBeVisible();
  await page.getByTestId('pause-menu').click();
  await step(2);
  expect(await page.evaluate(() => (window as any).__VOID__.state())).toBe('menu');
  await page.evaluate(() => (window as any).__VOID__.resume());
  expect(errors, errors.join('\n')).toEqual([]);
});
