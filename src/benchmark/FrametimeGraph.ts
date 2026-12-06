import { BENCH } from '../config/constants';

/** Warna segmen mengikuti suhu piringan KALA: dingin di sabuk, putih-panas, lalu bara di horizon. */
export const SEGMENT_COLORS = ['#2ad4ff', '#ffe9c4', '#ff8a2a'] as const;

export interface GraphData {
  ms: Float32Array;
  time: Float32Array;
  segment: Uint8Array;
  count: number;
}

export interface GraphStyle {
  /** Pengali ukuran (1 = piksel CSS; 2 = layar retina / gambar besar). */
  scale: number;
  /** Nama segmen & FPS rata-rata per segmen (label pita). */
  segmentNames: string[];
  segmentFps: number[];
  /** Teks satuan, mis. "FPS". */
  fpsUnit: string;
  /** Format angka sesuai bahasa (default: 1 desimal). */
  format?: (value: number) => string;
}

const GUIDE_FPS = [240, 144, 120, 60, 30, 20, 10, 5, 2, 1];

/**
 * Grafik frametime VOID BENCH: tiga pita segmen, garis bantu FPS (60, 30, …),
 * dan jejak frametime per kolom piksel (rentang min–max + garis rata-rata),
 * sehingga stutter terlihat sebagai paku ke atas.
 */
export function drawFrametimeGraph(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, data: GraphData, style: GraphStyle): void {
  const k = style.scale;
  const duration = BENCH.durationSeconds;
  const segW = w / BENCH.segments;
  const top = y + 26 * k;
  const bottom = y + h - 2 * k;
  const plotH = bottom - top;

  // ── Skala Y dari persentil 99,5 (paku langka tidak meratakan grafik) ──
  let maxMs = 20;
  if (data.count > 0) {
    const sorted = Float32Array.from(data.ms.subarray(0, data.count)).sort();
    const p = sorted[Math.min(data.count - 1, Math.floor(data.count * 0.995))];
    maxMs = Math.max(20, p * 1.3);
  }
  const yOf = (ms: number): number => bottom - Math.min(1, ms / maxMs) * plotH;

  ctx.save();
  // ── Pita segmen ──────────────────────────────────────────────────────────
  for (let s = 0; s < BENCH.segments; s++) {
    const sx = x + s * segW;
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, hexA(SEGMENT_COLORS[s], 0.0));
    grad.addColorStop(1, hexA(SEGMENT_COLORS[s], 0.09));
    ctx.fillStyle = grad;
    ctx.fillRect(sx, top, segW, plotH);
    if (s > 0) {
      ctx.fillStyle = 'rgba(159, 232, 255, 0.22)';
      ctx.fillRect(Math.round(sx), y + 4 * k, Math.max(1, k), h - 4 * k);
    }
    ctx.font = `600 ${11 * k}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = SEGMENT_COLORS[s];
    const name = style.segmentNames[s] ?? '';
    ctx.fillText(name, sx + 8 * k, y + 4 * k);
    const fps = style.segmentFps[s];
    if (fps > 0) {
      const label = `${style.format ? style.format(fps) : fps.toFixed(1)} ${style.fpsUnit}`;
      ctx.fillStyle = 'rgba(159, 232, 255, 0.62)';
      ctx.font = `400 ${11 * k}px "JetBrains Mono", monospace`;
      ctx.fillText(label, sx + 8 * k, y + 15 * k);
    }
  }

  // ── Garis bantu FPS ───────────────────────────────────────────────────────
  ctx.font = `400 ${10 * k}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'right';
  // Pilih maks. 3 garis dari FPS rendah ke tinggi, dengan jarak minimal supaya label tidak bertumpuk.
  let guides = 0;
  let prevMs = Infinity;
  for (let gi = GUIDE_FPS.length - 1; gi >= 0 && guides < 3; gi--) {
    const fps = GUIDE_FPS[gi];
    const ms = 1000 / fps;
    if (ms > maxMs * 0.96 || ms < maxMs * 0.08 || prevMs - ms < maxMs * 0.16) continue;
    prevMs = ms;
    guides++;
    const gy = Math.round(yOf(ms)) + 0.5;
    ctx.strokeStyle = 'rgba(159, 232, 255, 0.16)';
    ctx.lineWidth = Math.max(1, k * 0.75);
    ctx.setLineDash([3 * k, 4 * k]);
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(159, 232, 255, 0.5)';
    ctx.fillText(`${fps} ${style.fpsUnit}`, x + w - 4 * k, gy - 2 * k);
  }
  ctx.textAlign = 'left';

  // ── Jejak frametime per kolom ─────────────────────────────────────────────
  const cols = Math.max(1, Math.floor(w / Math.max(1, k)));
  const lo = new Float32Array(cols).fill(Infinity);
  const hi = new Float32Array(cols);
  const sum = new Float32Array(cols);
  const cnt = new Uint32Array(cols);
  const segOf = new Uint8Array(cols);
  for (let i = 0; i < data.count; i++) {
    const c = Math.min(cols - 1, Math.floor((data.time[i] / duration) * cols));
    const v = data.ms[i];
    if (v < lo[c]) lo[c] = v;
    if (v > hi[c]) hi[c] = v;
    sum[c] += v;
    cnt[c]++;
    segOf[c] = data.segment[i];
  }
  const colW = w / cols;
  for (let c = 0; c < cols; c++) {
    if (cnt[c] === 0) continue;
    const color = SEGMENT_COLORS[segOf[c]];
    ctx.fillStyle = hexA(color, 0.28);
    const y0 = yOf(hi[c]);
    const y1 = yOf(lo[c]);
    ctx.fillRect(x + c * colW, y0, Math.max(colW, 1), Math.max(1, y1 - y0));
  }
  ctx.lineWidth = 1.6 * k;
  ctx.lineJoin = 'round';
  for (let s = 0; s < BENCH.segments; s++) {
    ctx.strokeStyle = SEGMENT_COLORS[s];
    ctx.shadowColor = hexA(SEGMENT_COLORS[s], 0.6);
    ctx.shadowBlur = 6 * k;
    ctx.beginPath();
    let started = false;
    for (let c = 0; c < cols; c++) {
      if (cnt[c] === 0 || segOf[c] !== s) continue;
      const px = x + (c + 0.5) * colW;
      const py = yOf(sum[c] / cnt[c]);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // Garis dasar.
  ctx.fillStyle = 'rgba(159, 232, 255, 0.3)';
  ctx.fillRect(x, bottom, w, Math.max(1, k));
  ctx.restore();
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
