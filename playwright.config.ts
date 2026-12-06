import { defineConfig, devices } from '@playwright/test';

/**
 * Tes Playwright VOID PILOT.
 * - Menjalankan build produksi lewat `vite preview` supaya yang dites sama dengan yang di-deploy.
 * - Di mesin tanpa GPU (CI/cloud), Chromium memakai SwiftShader (software) — lambat tapi benar.
 *   Di laptop dengan GPU, tes memakai GPU sungguhan.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 720 },
    trace: 'off',
    launchOptions: {
      args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
