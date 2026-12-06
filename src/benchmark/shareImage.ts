import { drawFrametimeGraph, type GraphData } from './FrametimeGraph';

export interface ShareCardData {
  score: string;
  formula: string;
  title: string;
  subtitle: string;
  metrics: { label: string; value: string }[];
  system: { label: string; value: string }[];
  graph: GraphData;
  segmentNames: string[];
  segmentFps: number[];
  fpsUnit: string;
  format?: (value: number) => string;
}

const W = 1600;
const H = 900;

/**
 * Kartu hasil VOID BENCH 1600×900 untuk dibagikan: pemandangan KALA dari
 * layar hasil sebagai latar, skor, metrik, info sistem, dan grafik frametime.
 */
export async function composeShareImage(snapshot: CanvasImageSource | null, d: ShareCardData): Promise<Blob> {
  await Promise.all(
    ['900 64px Orbitron', '700 32px Orbitron', '500 32px Orbitron', '400 16px "JetBrains Mono"', '600 16px "JetBrains Mono"'].map((f) =>
      document.fonts.load(f).catch(() => undefined),
    ),
  );
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  if (snapshot) {
    const sw = (snapshot as HTMLCanvasElement).width || W;
    const sh = (snapshot as HTMLCanvasElement).height || H;
    const s = Math.max(W / sw, H / sh);
    // KALA digeser ke kanan supaya teks di kiri terbaca.
    ctx.drawImage(snapshot, W - sw * s + (sw * s - W) * 0.2, (H - sh * s) / 2, sw * s, sh * s);
  }
  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  shade.addColorStop(0.46, 'rgba(0, 0, 0, 0.7)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  const floor = ctx.createLinearGradient(0, H * 0.58, 0, H);
  floor.addColorStop(0, 'rgba(0, 0, 0, 0)');
  floor.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, H * 0.58, W, H * 0.42);

  const spacing = (px: number): void => {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${px}px`;
  };
  const L = 84;

  // ── Judul ──────────────────────────────────────────────────────────────
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#9fe8ff';
  ctx.font = '700 30px Orbitron';
  spacing(6);
  ctx.shadowColor = 'rgba(42, 212, 255, 0.7)';
  ctx.shadowBlur = 14;
  ctx.fillText(d.title, L, 104);
  ctx.shadowBlur = 0;
  spacing(0);
  ctx.font = '400 18px "JetBrains Mono"';
  ctx.fillStyle = 'rgba(159, 232, 255, 0.62)';
  ctx.fillText(d.subtitle, L, 138);

  // ── Skor ───────────────────────────────────────────────────────────────
  ctx.font = '900 168px Orbitron';
  spacing(4);
  ctx.fillStyle = '#ffe9c4';
  ctx.shadowColor = 'rgba(255, 138, 42, 0.75)';
  ctx.shadowBlur = 40;
  ctx.fillText(d.score, L - 6, 318);
  ctx.shadowBlur = 0;
  spacing(0);
  ctx.font = '400 20px "JetBrains Mono"';
  ctx.fillStyle = 'rgba(159, 232, 255, 0.7)';
  ctx.fillText(d.formula, L, 362);

  // ── Metrik ─────────────────────────────────────────────────────────────
  d.metrics.forEach((m, i) => {
    const x = L + i * 218;
    ctx.font = '400 15px "JetBrains Mono"';
    ctx.fillStyle = 'rgba(159, 232, 255, 0.58)';
    ctx.fillText(m.label, x, 428);
    ctx.font = '500 40px Orbitron';
    ctx.fillStyle = '#9fe8ff';
    ctx.shadowColor = 'rgba(42, 212, 255, 0.55)';
    ctx.shadowBlur = 10;
    ctx.fillText(m.value, x, 474);
    ctx.shadowBlur = 0;
  });

  // ── Sistem ─────────────────────────────────────────────────────────────
  d.system.forEach((s, i) => {
    const y = 532 + i * 30;
    ctx.font = '400 16px "JetBrains Mono"';
    ctx.fillStyle = 'rgba(159, 232, 255, 0.5)';
    ctx.fillText(s.label, L, y);
    ctx.font = '600 17px "JetBrains Mono"';
    ctx.fillStyle = '#d8f6ff';
    ctx.fillText(s.value, L + 150, y);
  });

  // ── Grafik frametime ───────────────────────────────────────────────────
  drawFrametimeGraph(ctx, L, 668, W - L * 2, 190, d.graph, {
    scale: 1.5,
    segmentNames: d.segmentNames,
    segmentFps: d.segmentFps,
    fpsUnit: d.fpsUnit,
    format: d.format,
  });

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob gagal'))), 'image/png'));
}

/** Unduh blob sebagai file. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
