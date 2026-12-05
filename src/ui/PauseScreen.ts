import { Screen, h, focusFirst } from './dom';
import type { StringKey } from './i18n';

export interface PauseActions {
  resume(): void;
  restart(): void;
  photo(): void;
  settings(): void;
  menu(): void;
}

/** Layar Jeda: lanjutkan, ulangi, photo mode, pengaturan, kembali ke menu. */
export class PauseScreen extends Screen {
  private readonly buttons: HTMLButtonElement[] = [];
  /** Diisi oleh scene yang sedang aktif (game). */
  handlers: PauseActions | null = null;

  constructor() {
    super('modal pause');
    const entries: [StringKey, () => void, string, boolean][] = [
      ['pause.resume', () => this.handlers?.resume(), 'resume', true],
      ['pause.restart', () => this.handlers?.restart(), 'restart', false],
      ['pause.photo', () => this.handlers?.photo(), 'photo', false],
      ['pause.settings', () => this.handlers?.settings(), 'settings', false],
      ['pause.menu', () => this.handlers?.menu(), 'menu', false],
    ];
    const list = h('div', { class: 'pause-list' });
    for (const [key, fn, id, primary] of entries) {
      const b = h('button', { class: primary ? 'btn primary' : 'btn', i18n: key, attrs: { 'data-testid': `pause-${id}` }, on: { click: fn } });
      this.buttons.push(b);
      list.append(b);
    }
    list.addEventListener('keydown', (e) => {
      const i = this.buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown') this.buttons[(i + 1) % this.buttons.length].focus();
      else if (e.key === 'ArrowUp') this.buttons[(i - 1 + this.buttons.length) % this.buttons.length].focus();
      else return;
      e.preventDefault();
    });
    this.el.append(
      h(
        'div',
        { class: 'panel solid', attrs: { role: 'dialog', 'aria-labelledby': 'pause-title', 'data-testid': 'pause' } },
        h('h2', { i18n: 'pause.title', attrs: { id: 'pause-title' } }),
        list,
      ),
    );
  }

  protected override onShow(): void {
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
