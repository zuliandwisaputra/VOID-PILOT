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
    /**
     * Hentikan loop, jalankan `frames` frame dengan dt tetap, lalu kembalikan
     * isi canvas sebagai data URL PNG (untuk screenshot deterministik).
     */
    capture: (frames = 1, dt = 1 / 60): string => {
      app.loop.stop();
      for (let i = 0; i < frames; i++) app.loop.step(dt);
      return app.renderer.canvas.toDataURL('image/png');
    },
    resume: () => app.loop.start(),
    /** Status pesawat untuk tes kontrol. */
    ship: () => {
      const s = app.world.ship;
      return {
        x: s.position.x,
        y: s.position.y,
        z: s.position.z,
        speed: s.speed,
        targetSpeed: s.targetSpeed,
        boost: s.boost,
        energy: s.energy,
        forward: s.forward.toArray(),
        up: s.up.toArray(),
        camera: app.world.rig.mode,
        fov: app.camera.fov,
      };
    },
    /** Gerakkan mouse sintetis (piksel) — tes kontrol tanpa Pointer Lock. */
    mouse: (dx: number, dy: number) => app.input.injectMouse(dx, dy),
  };
  (window as unknown as { __VOID__: typeof api }).__VOID__ = api;
}
