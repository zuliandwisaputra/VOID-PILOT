import { Screen, h, focusFirst } from './dom';
import { fmt, t, type StringKey } from './i18n';

export interface MenuActions {
  play(): void;
  bench(): void;
  settings(): void;
  credits(): void;
}

/** Menu utama: rata kiri, black hole KALA jadi "hero" di sisi kanan layar. */
export class MenuScreen extends Screen {
  private readonly items: HTMLButtonElement[] = [];
  private readonly best: HTMLElement;
  private readonly sys: HTMLElement;

  constructor(actions: MenuActions) {
    super('menu');
    const entries: [StringKey, () => void, string][] = [
      ['menu.play', actions.play, 'play'],
      ['menu.bench', actions.bench, 'bench'],
      ['menu.settings', actions.settings, 'settings'],
      ['menu.credits', actions.credits, 'credits'],
    ];
    const nav = h('nav', { class: 'menu-nav', attrs: { 'aria-label': 'Menu utama' } });
    for (const [key, fn, id] of entries) {
      const b = h('button', { class: 'menu-item', i18n: key, attrs: { 'data-testid': `menu-${id}` }, on: { click: fn } });
      b.addEventListener('mouseenter', () => b.focus({ preventScroll: true }));
      this.items.push(b);
      nav.append(b);
    }
    nav.addEventListener('keydown', (e) => {
      const i = this.items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown') this.items[(i + 1) % this.items.length].focus();
      else if (e.key === 'ArrowUp') this.items[(i - 1 + this.items.length) % this.items.length].focus();
      else return;
      e.preventDefault();
    });

    this.best = h('div', { class: 'best' });
    this.sys = h('div', { class: 'sys' });
    this.el.append(
      h(
        'header',
        {},
        h('h1', { class: 'wordmark' }, 'VOID', h('span', { text: 'PILOT' })),
        h('p', { class: 'tagline', i18n: 'app.tagline' }),
      ),
      nav,
      h('footer', { class: 'menu-foot' }, this.best, this.sys),
    );
  }

  setInfo(best: number, gpu: string, preset: string, resolution: string): void {
    this.best.replaceChildren(
      ...(best > 0 ? [h('div', { class: 'label', i18n: 'menu.best' }), h('div', { class: 'value', text: fmt(best) })] : []),
    );
    this.sys.replaceChildren(
      h('div', { text: gpu }),
      h('div', { text: `${preset} · ${resolution}` }),
      h('div', { class: 'label', text: t('menu.hint') }),
    );
  }

  protected override onShow(): void {
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
