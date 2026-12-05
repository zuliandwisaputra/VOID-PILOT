/** Statistik FPS bergulir untuk HUD (tanpa alokasi per frame). */
export class FrameStats {
  private readonly samples: Float32Array;
  private head = 0;
  private count = 0;
  private accum = 0;
  private sinceUpdate = 0;
  fps = 0;
  frameMs = 0;
  /** FPS 1% low dari jendela sampel. */
  low1 = 0;
  private readonly sorted: Float32Array;

  constructor(windowSize = 240, private readonly updateInterval = 0.5) {
    this.samples = new Float32Array(windowSize);
    this.sorted = new Float32Array(windowSize);
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
    this.accum = 0;
    this.sinceUpdate = 0;
  }

  push(frameMs: number): void {
    if (frameMs <= 0 || !Number.isFinite(frameMs)) return;
    if (this.count === this.samples.length) this.accum -= this.samples[this.head];
    else this.count++;
    this.samples[this.head] = frameMs;
    this.accum += frameMs;
    this.head = (this.head + 1) % this.samples.length;
    this.sinceUpdate += frameMs / 1000;
    if (this.sinceUpdate >= this.updateInterval) {
      this.sinceUpdate = 0;
      this.recompute();
    }
  }

  private recompute(): void {
    if (this.count === 0) return;
    this.frameMs = this.accum / this.count;
    this.fps = 1000 / this.frameMs;
    const n = this.count;
    for (let i = 0; i < n; i++) this.sorted[i] = this.samples[i];
    const view = this.sorted.subarray(0, n);
    view.sort();
    const worst = Math.max(1, Math.floor(n * 0.01));
    let sum = 0;
    for (let i = n - worst; i < n; i++) sum += view[i];
    this.low1 = 1000 / (sum / worst);
  }
}
