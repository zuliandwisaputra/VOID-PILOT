import { SEGMENT_COLORS, drawFrametimeGraph, type GraphData } from '../benchmark/FrametimeGraph';
import type { BenchRecord, BenchSummary } from '../benchmark/BenchMetrics';
import { BENCH } from '../config/constants';
import { PRESETS, PRESET_ORDER, type PresetId } from '../config/presets';
import { Screen, focusFirst, h } from './dom';
import { fmt, t, type StringKey } from './i18n';

const SEGMENT_KEYS: StringKey[] = ['bench.seg1', 'bench.seg2', 'bench.seg3'];
const SEGMENT_DESC: StringKey[] = ['bench.seg1.desc', 'bench.seg2.desc', 'bench.seg3.desc'];

export function segmentName(i: number): string {
  return t(SEGMENT_KEYS[i] ?? 'bench.seg1');
}

/** m:ss */
function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
}

export interface BenchSystemInfo {
  gpu: string;
  browser: string;
  resolution: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Intro
// ─────────────────────────────────────────────────────────────────────────────

export interface BenchIntroActions {
  start(): void;
  back(): void;
  setPreset(id: PresetId): void;
}

/** Layar pembuka VOID BENCH: rute 3 segmen, pilihan preset, info sistem. */
export class BenchIntroScreen extends Screen {
  handlers: BenchIntroActions | null = null;
  private readonly presetRow: HTMLElement;
  private readonly factor: HTMLElement;
  private readonly sys: HTMLElement;
  private readonly last: HTMLElement;
  private readonly notice: HTMLElement;
  private preset: PresetId = 'medium';

  constructor() {
    super('bench-intro');
    const route = h('ol', { class: 'bench-route' });
    for (let i = 0; i < BENCH.segments; i++) {
      const from = (i * BENCH.durationSeconds) / BENCH.segments;
      const to = ((i + 1) * BENCH.durationSeconds) / BENCH.segments;
      route.append(
        h(
          'li',
          { style: { '--seg': SEGMENT_COLORS[i] } as Partial<CSSStyleDeclaration> },
          h('span', { class: 'n', text: String(i + 1) }),
          h('span', { class: 'name', i18n: SEGMENT_KEYS[i] }),
          h('span', { class: 'span', text: `${clock(from)}–${clock(to)}` }),
          h('span', { class: 'desc', i18n: SEGMENT_DESC[i] }),
        ),
      );
    }
    this.presetRow = h('div', { class: 'segmented', attrs: { role: 'group', 'aria-label': t('bench.preset') } });
    this.factor = h('p', { class: 'note bench-factor' });
    this.sys = h('dl', { class: 'bench-sys' });
    this.last = h('p', { class: 'bench-last' });
    this.notice = h('p', { class: 'bench-notice', attrs: { role: 'alert', 'data-testid': 'bench-notice' } });

    this.el.append(
      h(
        'div',
        { class: 'panel solid bench-card', attrs: { role: 'dialog', 'aria-labelledby': 'bench-title', 'data-testid': 'bench-intro' } },
        h('h2', { class: 'bench-wordmark', text: 'VOID BENCH', attrs: { id: 'bench-title' } }),
        h('p', { class: 'lead', i18n: 'bench.lead' }),
        this.notice,
        route,
        h('div', { class: 'bench-field' }, h('span', { class: 'label', i18n: 'bench.preset' }), this.presetRow, this.factor),
        this.sys,
        this.last,
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn primary', i18n: 'bench.start', attrs: { 'data-testid': 'bench-start' }, on: { click: () => this.handlers?.start() } }),
          h('button', { class: 'btn', i18n: 'bench.back', attrs: { 'data-testid': 'bench-back' }, on: { click: () => this.handlers?.back() } }),
        ),
      ),
    );
  }

  setData(preset: PresetId, sys: BenchSystemInfo, last: BenchRecord | null): void {
    this.preset = preset;
    this.presetRow.replaceChildren(
      ...PRESET_ORDER.map((id) =>
        h('button', {
          class: id === 'insane' ? 'insane' : '',
          text: PRESETS[id].label,
          attrs: { 'aria-pressed': String(id === preset), 'data-testid': `bench-preset-${id}` },
          on: { click: () => this.handlers?.setPreset(id) },
        }),
      ),
    );
    this.factor.textContent = `${t('bench.factor')} ×${fmt(PRESETS[preset].benchmarkFactor, 2)} · ${t(`settings.presetNote.${preset}` as StringKey)}`;
    const row = (key: StringKey, value: string): HTMLElement[] => [h('dt', { i18n: key }), h('dd', { text: value })];
    this.sys.replaceChildren(...row('bench.gpu', sys.gpu), ...row('bench.browser', sys.browser), ...row('bench.resolution', sys.resolution));
    this.last.replaceChildren(
      ...(last
        ? [
            h('span', { class: 'label', i18n: 'bench.last' }),
            h('span', { class: 'value', text: fmt(last.score) }),
            h('span', { class: 'meta', text: `${PRESETS[last.preset].label} · ${shortDate(last.date)}` }),
          ]
        : []),
    );
  }

  /** Pesan (mis. run dibatalkan karena tab disembunyikan). Kosong = sembunyikan. */
  setNotice(text: string): void {
    this.notice.textContent = text;
    this.notice.style.display = text ? '' : 'none';
  }

  get selectedPreset(): PresetId {
    return this.preset;
  }

  protected override onShow(): void {
    requestAnimationFrame(() => this.el.querySelector<HTMLElement>('[data-testid="bench-start"]')?.focus({ preventScroll: true }));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Overlay saat run
// ─────────────────────────────────────────────────────────────────────────────

/** Overlay tipis selama run: segmen, FPS live, rel kemajuan, kartu judul segmen. */
export class BenchRunOverlay extends Screen {
  private readonly segLabel: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly ms: HTMLElement;
  private readonly fills: HTMLElement[] = [];
  private readonly clockEl: HTMLElement;
  private readonly card: HTMLElement;
  private readonly cardN: HTMLElement;
  private readonly cardName: HTMLElement;
  private readonly countdown: HTMLElement;
  private shownSeg = -1;
  private shownFps = '';
  private shownClock = '';
  private shownCount = '';

  constructor() {
    super('bench-run');
    this.el.setAttribute('data-testid', 'bench-run');
    this.segLabel = h('div', { class: 'seg' });
    this.fps = h('span', { class: 'fps-value', text: '--' });
    this.ms = h('span', { class: 'ms', text: '' });
    const rail = h('div', { class: 'rail' });
    for (let i = 0; i < BENCH.segments; i++) {
      const fill = h('i');
      this.fills.push(fill);
      rail.append(h('div', { class: 'part', style: { '--seg': SEGMENT_COLORS[i] } as Partial<CSSStyleDeclaration> }, fill));
    }
    this.clockEl = h('span', { class: 'clock' });
    this.cardN = h('div', { class: 'n' });
    this.cardName = h('div', { class: 'name' });
    this.card = h('div', { class: 'seg-card' }, this.cardN, this.cardName);
    this.countdown = h('div', { class: 'countdown', attrs: { 'aria-live': 'polite' } });
    this.el.append(
      h('div', { class: 'tl' }, h('div', { class: 'mark', text: 'VOID BENCH' }), this.segLabel),
      h('div', { class: 'tr' }, this.fps, h('span', { class: 'unit', text: 'FPS' }), this.ms),
      this.card,
      this.countdown,
      h('div', { class: 'bottom' }, rail, h('div', { class: 'meta' }, this.clockEl, h('span', { class: 'cancel', i18n: 'bench.cancel' }))),
    );
  }

  /** Hitung mundur pemanasan (0 = sembunyikan). */
  setCountdown(seconds: number): void {
    const text = seconds > 0 ? String(Math.ceil(seconds)) : '';
    if (text === this.shownCount) return;
    this.shownCount = text;
    this.countdown.textContent = text;
    this.countdown.classList.toggle('show', text !== '');
    if (text) {
      // Picu ulang animasi denyut setiap angka berganti.
      this.countdown.classList.remove('tick');
      void this.countdown.offsetWidth;
      this.countdown.classList.add('tick');
    }
  }

  update(t: number, segment: number, fps: number, frameMs: number, showCard: boolean): void {
    if (segment !== this.shownSeg) {
      this.shownSeg = segment;
      this.segLabel.textContent = segmentName(segment);
      this.segLabel.style.color = SEGMENT_COLORS[segment];
      this.cardN.textContent = `${segment + 1} / ${BENCH.segments}`;
      this.cardName.textContent = segmentName(segment);
      this.card.style.setProperty('--seg', SEGMENT_COLORS[segment]);
    }
    this.card.classList.toggle('show', showCard);
    const segLen = BENCH.durationSeconds / BENCH.segments;
    for (let i = 0; i < this.fills.length; i++) {
      const k = Math.min(1, Math.max(0, (t - i * segLen) / segLen));
      this.fills[i].style.transform = `scaleX(${k})`;
    }
    const f = fps > 0 ? fmt(fps, 0) : '--';
    if (f !== this.shownFps) {
      this.shownFps = f;
      this.fps.textContent = f;
      this.ms.textContent = frameMs > 0 ? `${fmt(frameMs, 1)} ms` : '';
    }
    const c = `${clock(t)} / ${clock(BENCH.durationSeconds)}`;
    if (c !== this.shownClock) {
      this.shownClock = c;
      this.clockEl.textContent = c;
    }
  }

  reset(): void {
    this.shownSeg = -1;
    this.shownFps = '';
    this.shownClock = '';
    this.setCountdown(0);
    this.card.classList.remove('show');
    for (const f of this.fills) f.style.transform = 'scaleX(0)';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Hasil
// ─────────────────────────────────────────────────────────────────────────────

export interface BenchResultsData {
  score: number;
  summary: BenchSummary;
  preset: PresetId;
  sys: BenchSystemInfo;
  graph: GraphData;
  history: BenchRecord[];
  /** FPS rata-rata menempel di refresh rate monitor. */
  vsyncLimited: boolean;
}

export interface BenchResultsActions {
  save(): void;
  again(): void;
  menu(): void;
}

const COUNT_DELAY = 0.5;
const COUNT_SECONDS = 1.8;

/**
 * Layar hasil VOID BENCH: skor besar di tengah beserta rumusnya, metrik,
 * grafik frametime per segmen, riwayat 10 run, info sistem, dan tombol
 * "Simpan sebagai gambar" / "Ulangi".
 */
export class BenchResultsScreen extends Screen {
  handlers: BenchResultsActions | null = null;
  private readonly scoreEl: HTMLElement;
  private readonly formula: HTMLElement;
  private readonly metrics: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly history: HTMLOListElement;
  private readonly sys: HTMLElement;
  private readonly note: HTMLElement;
  private readonly saveBtn: HTMLButtonElement;
  private data: BenchResultsData | null = null;
  private target = 0;
  private shown = -1;
  private countTime = 0;
  private readonly onResize = (): void => this.drawGraph();

  constructor() {
    super('bench-results');
    this.scoreEl = h('div', { class: 'bench-score', text: '0', attrs: { 'data-testid': 'bench-score' } });
    this.formula = h('p', { class: 'formula' });
    this.metrics = h('div', { class: 'bench-metrics', attrs: { 'data-testid': 'bench-metrics' } });
    this.canvas = h('canvas', { class: 'graph', attrs: { 'data-testid': 'bench-graph', role: 'img', 'aria-label': t('bench.graph') } });
    this.history = h('ol', { class: 'bench-history', attrs: { 'data-testid': 'bench-history' } });
    this.sys = h('dl', { class: 'bench-sys inline' });
    this.note = h('p', { class: 'note vsync', i18n: 'bench.vsync' });
    this.saveBtn = h('button', { class: 'btn', i18n: 'bench.save', attrs: { 'data-testid': 'bench-save' }, on: { click: () => this.handlers?.save() } });

    this.el.append(
      h(
        'div',
        { class: 'bench-result-wrap', attrs: { role: 'dialog', 'aria-labelledby': 'bench-result-title', 'data-testid': 'bench-results' } },
        h('h2', { class: 'bench-done', i18n: 'bench.done', attrs: { id: 'bench-result-title' } }),
        this.scoreEl,
        this.formula,
        this.metrics,
        h(
          'div',
          { class: 'bench-grid' },
          h('figure', { class: 'panel bench-graph' }, h('figcaption', { class: 'label', i18n: 'bench.graph' }), this.canvas),
          h('section', { class: 'panel bench-hist' }, h('h3', { class: 'label', i18n: 'bench.history' }), this.history),
        ),
        this.sys,
        this.note,
        h(
          'div',
          { class: 'btn-row' },
          this.saveBtn,
          h('button', { class: 'btn primary', i18n: 'bench.again', attrs: { 'data-testid': 'bench-again' }, on: { click: () => this.handlers?.again() } }),
          h('button', { class: 'btn', i18n: 'bench.menu', attrs: { 'data-testid': 'bench-menu' }, on: { click: () => this.handlers?.menu() } }),
        ),
      ),
    );
  }

  setData(d: BenchResultsData): void {
    this.data = d;
    const o = d.summary.overall;
    const p = PRESETS[d.preset];
    this.target = d.score;
    this.shown = -1;
    this.countTime = 0;
    this.scoreEl.textContent = '0';
    this.formula.textContent = `(0,7 × ${fmt(o.avgFps, 1)} + 0,3 × ${fmt(o.low1Fps, 1)}) × 100 × ${fmt(p.benchmarkFactor, 2)} ${p.label}`;
    const metric = (key: StringKey, value: string, unit: string): HTMLElement =>
      h('div', { class: 'metric' }, h('span', { class: 'label', i18n: key }), h('span', { class: 'value', text: value }, h('small', { text: unit })));
    this.metrics.replaceChildren(
      metric('bench.avg', fmt(o.avgFps, 1), ' FPS'),
      metric('bench.low', fmt(o.low1Fps, 1), ' FPS'),
      metric('bench.min', fmt(o.minFps, 1), ' FPS'),
      metric('bench.frametime', fmt(o.avgMs, 2), ' ms'),
    );
    const row = (key: StringKey, value: string): HTMLElement[] => [h('dt', { i18n: key }), h('dd', { text: value })];
    this.sys.replaceChildren(
      ...row('bench.gpu', d.sys.gpu),
      ...row('bench.browser', d.sys.browser),
      ...row('bench.resolution', d.sys.resolution),
      ...row('bench.preset', p.label),
    );
    this.note.style.display = d.vsyncLimited ? '' : 'none';
    this.renderHistory(d.history);
    this.drawGraph();
  }

  private renderHistory(list: BenchRecord[]): void {
    const max = Math.max(1, ...list.map((r) => r.score));
    if (list.length === 0) {
      this.history.replaceChildren(h('li', { class: 'empty', i18n: 'bench.historyEmpty' }));
      return;
    }
    this.history.replaceChildren(
      ...list.map((r, i) =>
        h(
          'li',
          { class: i === 0 ? 'current' : '', style: { '--w': `${Math.max(4, (r.score / max) * 100)}%` } as Partial<CSSStyleDeclaration> },
          h('span', { class: 'score', text: fmt(r.score) }),
          h('span', { class: 'preset', text: PRESETS[r.preset].label }),
          h('span', { class: 'fps', text: `${fmt(r.avgFps, 1)} FPS` }),
          h('span', { class: 'date', text: i === 0 ? t('bench.thisRun') : shortDate(r.date) }),
        ),
      ),
    );
  }

  /** Gambar ulang grafik (ukuran mengikuti elemen, tajam di layar retina). */
  drawGraph(): void {
    const d = this.data;
    if (!d || !this.visible) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    drawFrametimeGraph(ctx, 0, 0, this.canvas.width, this.canvas.height, d.graph, {
      scale: dpr,
      segmentNames: [0, 1, 2].map(segmentName),
      segmentFps: d.summary.segments.map((s) => s.avgFps),
      fpsUnit: 'FPS',
      format: (v) => fmt(v, 1),
    });
  }

  setSaving(on: boolean): void {
    this.saveBtn.disabled = on;
    this.saveBtn.textContent = t(on ? 'bench.saving' : 'bench.save');
  }

  /** Animasi hitung naik skor. */
  update(dt: number): void {
    if (!this.visible || this.shown === this.target) return;
    this.countTime += dt;
    const k = Math.min(1, Math.max(0, (this.countTime - COUNT_DELAY) / COUNT_SECONDS));
    const e = 1 - Math.pow(1 - k, 3);
    const value = k >= 1 ? this.target : Math.round(this.target * e);
    if (value !== this.shown) {
      this.scoreEl.textContent = fmt(value);
      this.shown = value;
    }
  }

  protected override onShow(): void {
    window.addEventListener('resize', this.onResize);
    requestAnimationFrame(() => {
      this.drawGraph();
      this.el.querySelector<HTMLElement>('[data-testid="bench-again"]')?.focus({ preventScroll: true });
    });
  }

  protected override onHide(): void {
    window.removeEventListener('resize', this.onResize);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Kalibrasi (deteksi preset otomatis)
// ─────────────────────────────────────────────────────────────────────────────

/** Panel kecil saat deteksi preset otomatis berjalan (5 detik). */
export class CalibrationScreen extends Screen {
  private readonly bar: HTMLElement;
  private readonly status: HTMLElement;
  private shown = '';

  constructor() {
    super('calibration');
    this.bar = h('i');
    this.status = h('p', { class: 'status', attrs: { 'aria-live': 'polite' } });
    this.el.append(
      h(
        'div',
        { class: 'panel solid calib-card', attrs: { 'data-testid': 'calibration', role: 'status' } },
        h('h2', { i18n: 'calib.title' }),
        h('p', { class: 'sub', i18n: 'calib.body' }),
        h('div', { class: 'bar' }, this.bar),
        this.status,
      ),
    );
  }

  update(progress: number, testing: string, result: string | null): void {
    this.bar.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
    const text = result ? `${t('calib.result')}: ${result}` : `${t('calib.testing')} ${testing}…`;
    if (text !== this.shown) {
      this.shown = text;
      this.status.textContent = text;
      this.status.classList.toggle('done', !!result);
    }
  }

  protected override onShow(): void {
    this.shown = '';
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
