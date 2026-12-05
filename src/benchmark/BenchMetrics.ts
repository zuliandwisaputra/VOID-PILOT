import { BENCH, STORAGE_KEYS } from '../config/constants';
import { isPresetId, type PresetId } from '../config/presets';
import { summarizeFrames, type FrameSummary } from '../core/FrameRecorder';

/** Ringkasan satu run VOID BENCH. */
export interface BenchSummary {
  overall: FrameSummary;
  /** Satu ringkasan per segmen (sabuk, lensing, horizon). */
  segments: FrameSummary[];
}

/** Satu entri riwayat (disimpan di localStorage). */
export interface BenchRecord {
  score: number;
  preset: PresetId;
  avgFps: number;
  low1Fps: number;
  minFps: number;
  avgMs: number;
  /** FPS rata-rata per segmen. */
  segmentFps: number[];
  gpu: string;
  browser: string;
  resolution: string;
  /** Waktu selesai (ISO 8601). */
  date: string;
}

/** Jumlah hasil yang disimpan (PRD: 10 terakhir). */
export const HISTORY_SIZE = 10;
/** Kapasitas rekaman: 90 detik di monitor 240 Hz + cadangan. */
const CAPACITY = 240 * 100;

/**
 * Rumus skor PRD:
 * Skor = round((0,7 × FPS rata-rata + 0,3 × FPS 1% low) × 100 × faktor preset).
 */
export function benchScore(avgFps: number, low1Fps: number, presetFactor: number): number {
  return Math.round((0.7 * avgFps + 0.3 * low1Fps) * 100 * presetFactor);
}

/**
 * Perekam frametime VOID BENCH: setiap frame disimpan bersama waktu jalurnya
 * dan segmennya (untuk grafik & ringkasan per segmen). Tanpa alokasi per frame.
 */
export class BenchRecorder {
  readonly ms = new Float32Array(CAPACITY);
  readonly time = new Float32Array(CAPACITY);
  readonly segment = new Uint8Array(CAPACITY);
  count = 0;
  private readonly scratch = new Float32Array(CAPACITY);
  private readonly segBuf = new Float32Array(CAPACITY);

  reset(): void {
    this.count = 0;
  }

  /** Catat satu frame. Frame > 1 detik (tab tersembunyi/jeda) diabaikan. */
  push(frameMs: number, pathTime: number, segment: number): void {
    if (!(frameMs > 0) || frameMs > 1000 || this.count >= CAPACITY) return;
    const i = this.count++;
    this.ms[i] = frameMs;
    this.time[i] = pathTime;
    this.segment[i] = segment;
  }

  summary(): BenchSummary {
    const overall = summarizeFrames(this.ms, this.count, this.scratch);
    const segments: FrameSummary[] = [];
    for (let s = 0; s < BENCH.segments; s++) {
      let n = 0;
      for (let i = 0; i < this.count; i++) if (this.segment[i] === s) this.segBuf[n++] = this.ms[i];
      segments.push(summarizeFrames(this.segBuf, n, this.scratch));
    }
    return { overall, segments };
  }
}

/** Riwayat 10 hasil terakhir (terbaru di depan). */
export function loadHistory(): BenchRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.benchHistory);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(list)) return [];
    return list.filter((r): r is BenchRecord => !!r && typeof r === 'object' && typeof r.score === 'number' && isPresetId(r.preset)).slice(0, HISTORY_SIZE);
  } catch {
    return [];
  }
}

/** Tambah hasil ke riwayat; mengembalikan riwayat baru. */
export function saveToHistory(record: BenchRecord): BenchRecord[] {
  const list = [record, ...loadHistory()].slice(0, HISTORY_SIZE);
  try {
    localStorage.setItem(STORAGE_KEYS.benchHistory, JSON.stringify(list));
  } catch {
    /* penyimpanan penuh / diblokir: riwayat hanya untuk sesi ini */
  }
  return list;
}
