import type { App } from './App';

/**
 * API kecil di `window.__VOID__` untuk tes otomatis (Playwright) dan debugging
 * dari console browser.
 */
export function installDebugApi(app: App): void {
  const api = {
    app,
    state: () => app.states.current,
    preset: () => app.preset.id,
    setPreset: (id: Parameters<App['setPreset']>[0]) => app.setPreset(id),
    fps: () => ({ fps: app.frameStats.fps, low1: app.frameStats.low1, ms: app.frameStats.frameMs }),
    go: (id: Parameters<App['states']['go']>[0], params?: unknown) => app.states.go(id, params),
  };
  (window as unknown as { __VOID__: typeof api }).__VOID__ = api;
}
