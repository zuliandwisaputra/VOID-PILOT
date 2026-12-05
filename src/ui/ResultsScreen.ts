import type { FrameSummary } from '../core/FrameRecorder';
import type { ScoreResult } from '../gameplay/score';
import { Screen, focusFirst, formatClock, h } from './dom';
import { fmt, t, type StringKey } from './i18n';

export interface ResultsData {
  score: ScoreResult;
  dataTB: number;
  cells: number;
  cellsTotal: number;
  /** Jam misi (waktu pesawat, melambat oleh dilatasi). */
  shipTime: number;
  /** Waktu nyata sejak terbang. */
  realTime: number;
  closestRs: number;
  collisions: number;
  fps: FrameSummary;
  preset: string;
  /** Skor terbaik setelah run ini & apakah run ini memecahkannya. */
  best: number;
  newBest: boolean;
}

export interface ResultsActions {
  again(): void;
  menu(): void;
}

type ValueId = 'data' | 'cells' | 'time' | 'timeSub' | 'closest' | 'collisions' | 'fpsAvg' | 'fpsLow' | 'fpsMin' | 'preset';

/** Durasi animasi hitung naik skor (detik) & jeda sebelum mulai. */
const COUNT_DELAY = 0.7;
const COUNT_SECONDS = 2.2;

/**
 * Layar hasil misi (PRD): skor besar dengan rumusnya, data terkumpul, waktu
 * tempuh (jam pesawat vs waktu nyata), jarak terdekat, tabrakan, dan
 * statistik FPS run ini. Skor dihitung naik saat layar muncul.
 */
export class ResultsScreen extends Screen {
  handlers: ResultsActions | null = null;
  private readonly scoreEl: HTMLElement;
  private readonly formula: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly values = {} as Record<ValueId, HTMLElement>;
  private target = 0;
  private shown = -1;
  private countTime = 0;

  constructor() {
    super('results results-screen white');
    const v = (id: ValueId, cls = 'value'): HTMLElement => (this.values[id] = h('span', { class: cls, text: '—' }));
    const stat = (key: StringKey, el: HTMLElement, sub?: HTMLElement): HTMLElement =>
      h('div', { class: 'stat' }, h('span', { class: 'label', i18n: key }), el, ...(sub ? [sub] : []));

    this.scoreEl = h('div', { class: 'big-score', text: '0', attrs: { 'data-testid': 'results-score' } });
    this.formula = h('div', { class: 'formula' });
    this.badge = h('div', { class: 'badge', i18n: 'results.newBest', attrs: { 'data-testid': 'results-best' } });
    this.bestEl = h('div', { class: 'best' });

    this.el.append(
      h(
        'div',
        { class: 'panel solid results-card complete', attrs: { role: 'dialog', 'aria-labelledby': 'results-title', 'data-testid': 'results' } },
        h('div', { class: 'kicker', i18n: 'results.kicker' }),
        h('h2', { i18n: 'results.title', attrs: { id: 'results-title' } }),
        h('p', { class: 'sub', i18n: 'results.subtitle' }),
        h(
          'div',
          { class: 'big-score-row' },
          h('div', {}, h('span', { class: 'label', i18n: 'results.score' }), this.scoreEl, this.formula),
          h('div', { class: 'best-col' }, this.badge, this.bestEl),
        ),
        h(
          'div',
          { class: 'stat-grid four' },
          stat('results.data', v('data'), v('cells', 'sub-value')),
          stat('results.time', v('time'), v('timeSub', 'sub-value')),
          stat('results.closest', v('closest')),
          stat('results.collisions', v('collisions')),
        ),
        h('div', { class: 'section-label', i18n: 'results.performance' }),
        h(
          'div',
          { class: 'stat-grid four perf', attrs: { 'data-testid': 'results-fps' } },
          stat('results.fpsAvg', v('fpsAvg')),
          stat('results.fpsLow', v('fpsLow')),
          stat('results.fpsMin', v('fpsMin')),
          stat('results.preset', v('preset')),
        ),
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn primary', i18n: 'results.again', attrs: { 'data-testid': 'results-again' }, on: { click: () => this.handlers?.again() } }),
          h('button', { class: 'btn', i18n: 'results.menu', attrs: { 'data-testid': 'results-menu' }, on: { click: () => this.handlers?.menu() } }),
        ),
      ),
    );
  }

  setData(d: ResultsData): void {
    const V = this.values;
    this.target = d.score.total;
    this.shown = -1;
    this.countTime = 0;
    this.scoreEl.textContent = '0';
    this.formula.textContent = `${fmt(d.dataTB)} TB × ${fmt(d.score.multiplier, 2)}${d.score.bonus > 0 ? ` + ${fmt(d.score.bonus)}` : ''}`;
    this.formula.title = `${t('results.data')} × ${t('results.multiplier')}${d.score.bonus > 0 ? ` + ${t('results.bonus')}` : ''}`;
    this.badge.style.display = d.newBest ? '' : 'none';
    this.bestEl.textContent = d.newBest ? '' : `${t('results.best')} ${fmt(d.best)}`;
    V.data.textContent = `${fmt(d.dataTB)} TB`;
    V.cells.textContent = `${d.cells} / ${d.cellsTotal} · ${t('hud.cells')}`;
    V.time.textContent = formatClock(d.shipTime);
    V.timeSub.textContent = `${t('results.shipClock')} · ${formatClock(d.realTime)} ${t('results.realTime')}`;
    V.closest.textContent = `${fmt(d.closestRs, 3)} Rs`;
    V.collisions.textContent = String(d.collisions);
    V.fpsAvg.textContent = d.fps.frames > 0 ? fmt(d.fps.avgFps, 1) : '—';
    V.fpsLow.textContent = d.fps.frames > 0 ? fmt(d.fps.low1Fps, 1) : '—';
    V.fpsMin.textContent = d.fps.frames > 0 ? fmt(d.fps.minFps, 1) : '—';
    V.preset.textContent = d.preset;
  }

  /** Animasi hitung naik skor (dipanggil tiap frame selama layar tampil). */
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

  /** Langsung tampilkan skor akhir (tes / klik). */
  finishCount(): void {
    this.countTime = COUNT_DELAY + COUNT_SECONDS;
    this.update(0);
  }

  protected override onShow(): void {
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
