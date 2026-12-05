import { AUTO_DETECT_SECONDS, AUTO_DETECT_TARGET_FPS, type PresetId } from '../config/presets';

/** Lama satu uji preset (detik nyata) & masa pemanasan yang tidak diukur. */
const TEST_SECONDS = AUTO_DETECT_SECONDS / 2;
const WARM_SECONDS = 0.6;
const WARM_FRAMES = 6;

export interface DetectProgress {
  /** 0..1 kemajuan total. */
  progress: number;
  /** Preset yang sedang diuji. */
  testing: PresetId;
  /** Hasil (setelah selesai). */
  result: PresetId | null;
}

/**
 * Deteksi preset otomatis (PRD: tes ringan 5 detik, pilih preset yang
 * mencapai 60 FPS). Dua uji masing-masing 2,5 detik di jalur VOID BENCH:
 * High dulu; jika lolos coba Ultra, jika tidak coba Medium (lalu Low).
 * Insane tidak pernah dipilih otomatis (khusus stress test).
 */
export class AutoDetect {
  result: PresetId | null = null;
  readonly measured: Partial<Record<PresetId, number>> = {};
  private testing: PresetId = 'high';
  private step = 0;
  private time = 0;
  private frames = 0;
  private sumMs = 0;
  private apply: (id: PresetId) => void = () => {};

  get done(): boolean {
    return this.result !== null;
  }

  get state(): DetectProgress {
    const k = Math.min(1, (this.step * TEST_SECONDS + Math.min(this.time, TEST_SECONDS)) / AUTO_DETECT_SECONDS);
    return { progress: this.done ? 1 : k, testing: this.testing, result: this.result };
  }

  /** Mulai; `apply` mengganti preset grafis (berat, dipanggil di luar pengukuran). */
  start(apply: (id: PresetId) => void): void {
    this.apply = apply;
    this.result = null;
    this.step = 0;
    for (const k of Object.keys(this.measured)) delete this.measured[k as PresetId];
    this.begin('high');
  }

  private begin(id: PresetId): void {
    this.testing = id;
    this.time = 0;
    this.frames = 0;
    this.sumMs = 0;
    this.apply(id);
  }

  /** Dipanggil tiap frame dengan durasi frame nyata (ms). */
  update(frameMs: number): void {
    if (this.done) return;
    const dt = Math.min(frameMs, 500) / 1000;
    this.time += dt;
    if (this.time > WARM_SECONDS) {
      this.frames++;
      if (this.frames > WARM_FRAMES) this.sumMs += frameMs;
    }
    if (this.time < TEST_SECONDS) return;
    const counted = this.frames - WARM_FRAMES;
    const fps = counted > 0 && this.sumMs > 0 ? (1000 * counted) / this.sumMs : 0;
    this.measured[this.testing] = fps;
    const pass = fps >= AUTO_DETECT_TARGET_FPS;
    if (this.step === 0) {
      this.step = 1;
      this.begin(pass ? 'ultra' : 'medium');
      return;
    }
    if (this.testing === 'ultra') this.result = pass ? 'ultra' : 'high';
    else this.result = pass ? 'medium' : 'low';
    this.apply(this.result);
  }
}
