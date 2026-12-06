/**
 * Game loop berbasis requestAnimationFrame.
 * - `dt` dibatasi supaya tab yang lama tidak aktif tidak membuat fisika meledak.
 * - Mode "fixed step" dipakai untuk tes/screenshot deterministik.
 */
export type FrameCallback = (dt: number, time: number, frameMs: number) => void;

export class GameLoop {
  private rafId = 0;
  private last = 0;
  private running = false;
  /** Waktu total (detik) sejak loop mulai, tidak termasuk saat dihentikan. */
  time = 0;
  /** Jika > 0, setiap frame memakai dt tetap ini (untuk capture deterministik). */
  fixedStep = 0;
  maxDt = 0.1;

  constructor(private readonly callback: FrameCallback) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Jalankan satu frame secara manual (dipakai saat loop dihentikan untuk capture). */
  step(dt: number): void {
    this.time += dt;
    this.callback(dt, this.time, dt * 1000);
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);
    const frameMs = Math.max(0, now - this.last);
    this.last = now;
    const dt = this.fixedStep > 0 ? this.fixedStep : Math.min(frameMs / 1000, this.maxDt);
    this.time += dt;
    this.callback(dt, this.time, frameMs);
  };
}
