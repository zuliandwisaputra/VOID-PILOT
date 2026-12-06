/** Ringkasan performa satu run (misi atau benchmark). */
export interface FrameSummary {
  frames: number;
  /** Total waktu terekam (detik). */
  seconds: number;
  avgFps: number;
  /** Rata-rata FPS dari 1% frame terlambat. */
  low1Fps: number;
  /** FPS dari frame terlambat (frame > 1 detik dianggap jeda tab, diabaikan). */
  minFps: number;
  avgMs: number;
}

const EMPTY: FrameSummary = { frames: 0, seconds: 0, avgFps: 0, low1Fps: 0, minFps: 0, avgMs: 0 };

/**
 * Ringkas `n` frametime pertama dari `ms` (urutan bebas). `scratch` minimal
 * sepanjang `n` dipakai untuk mengurutkan (tanpa alokasi). FPS 1% low =
 * rata-rata 1% frame paling lambat, dinyatakan sebagai FPS.
 */
export function summarizeFrames(ms: Float32Array, n: number, scratch: Float32Array): FrameSummary {
  if (n <= 0) return { ...EMPTY };
  let sum = 0;
  let worst = 0;
  for (let i = 0; i < n; i++) {
    const v = ms[i];
    sum += v;
    if (v > worst) worst = v;
  }
  const view = scratch.subarray(0, n);
  view.set(ms.subarray(0, n));
  view.sort();
  const k = Math.max(1, Math.floor(n * 0.01));
  let slow = 0;
  for (let i = n - k; i < n; i++) slow += view[i];
  const avgMs = sum / n;
  return { frames: n, seconds: sum / 1000, avgFps: 1000 / avgMs, low1Fps: 1000 / (slow / k), minFps: 1000 / worst, avgMs };
}

/**
 * Perekam frametime untuk satu run panjang (tanpa alokasi per frame).
 * Buffer ring: run yang lebih panjang dari kapasitas menyimpan frame terbaru.
 */
export class FrameRecorder {
  private readonly ms: Float32Array;
  private readonly sortBuf: Float32Array;
  private head = 0;
  private count = 0;

  constructor(capacity = 60 * 60 * 15) {
    this.ms = new Float32Array(capacity);
    this.sortBuf = new Float32Array(capacity);
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
  }

  get frames(): number {
    return this.count;
  }

  push(frameMs: number): void {
    if (!(frameMs > 0) || frameMs > 1000) return;
    this.ms[this.head] = frameMs;
    this.head = (this.head + 1) % this.ms.length;
    if (this.count < this.ms.length) this.count++;
  }

  /** Frametime ke-i (urut waktu, 0 = terlama yang masih tersimpan). */
  at(i: number): number {
    const start = this.count < this.ms.length ? 0 : this.head;
    return this.ms[(start + i) % this.ms.length];
  }

  summary(): FrameSummary {
    return summarizeFrames(this.ms, this.count, this.sortBuf);
  }
}
