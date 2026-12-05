import { Screen, focusFirst, formatClock, h } from './dom';
import { fmt, type StringKey } from './i18n';

export interface FailedStats {
  dataTB: number;
  cells: number;
  cellsTotal: number;
  time: number;
  closestRs: number;
  collisions: number;
}

export interface FailedActions {
  retry(): void;
  menu(): void;
}

/** Layar "Misi Gagal" (hull 0%): ringkasan run + Ulangi / Menu. */
export class FailedScreen extends Screen {
  handlers: FailedActions | null = null;
  private readonly values: Record<'data' | 'cells' | 'time' | 'closest' | 'collisions', HTMLElement>;

  constructor() {
    super('results failed-screen');
    const v = (): HTMLElement => h('span', { class: 'value', text: '—' });
    this.values = { data: v(), cells: v(), time: v(), closest: v(), collisions: v() };
    const stat = (key: StringKey, el: HTMLElement): HTMLElement => h('div', { class: 'stat' }, h('span', { class: 'label', i18n: key }), el);
    this.el.append(
      h(
        'div',
        { class: 'panel solid results-card failed', attrs: { role: 'dialog', 'aria-labelledby': 'failed-title', 'data-testid': 'failed' } },
        h('div', { class: 'kicker', text: 'HULL 0%' }),
        h('h2', { i18n: 'failed.title', attrs: { id: 'failed-title' } }),
        h('p', { class: 'sub', i18n: 'failed.subtitle' }),
        h(
          'div',
          { class: 'stat-grid five' },
          stat('results.data', this.values.data),
          stat('hud.cells', this.values.cells),
          stat('results.time', this.values.time),
          stat('results.closest', this.values.closest),
          stat('results.collisions', this.values.collisions),
        ),
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn primary', i18n: 'failed.retry', attrs: { 'data-testid': 'failed-retry' }, on: { click: () => this.handlers?.retry() } }),
          h('button', { class: 'btn', i18n: 'failed.menu', attrs: { 'data-testid': 'failed-menu' }, on: { click: () => this.handlers?.menu() } }),
        ),
      ),
    );
  }

  setStats(s: FailedStats): void {
    this.values.data.textContent = `${fmt(s.dataTB)} TB`;
    this.values.cells.textContent = `${s.cells} / ${s.cellsTotal}`;
    this.values.time.textContent = formatClock(s.time);
    this.values.closest.textContent = `${fmt(s.closestRs, 1)} Rs`;
    this.values.collisions.textContent = String(s.collisions);
  }

  protected override onShow(): void {
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
