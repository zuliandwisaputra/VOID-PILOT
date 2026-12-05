import { Screen, h } from './dom';
import { t, type StringKey } from './i18n';

/** Layar loading: wordmark, tagline, progress bar, dan status langkah. */
export class LoadingScreen extends Screen {
  private readonly bar: HTMLElement;
  private readonly status: HTMLElement;
  private readonly pct: HTMLElement;

  constructor() {
    super('loading');
    this.bar = h('i');
    this.status = h('span', { i18n: 'loading.title' });
    this.pct = h('span', { class: 'value', text: '0%' });
    this.el.append(
      h(
        'div',
        { class: 'loading-inner' },
        h('h1', { class: 'wordmark', text: 'VOID PILOT' }),
        h('p', { class: 'tagline', i18n: 'app.tagline' }),
        h('div', { class: 'loading-bar' }, this.bar),
        h('div', { class: 'loading-status' }, this.status, this.pct),
      ),
    );
  }

  set(progress: number, key: StringKey): void {
    const p = Math.round(Math.min(1, Math.max(0, progress)) * 100);
    this.bar.style.width = `${p}%`;
    this.pct.textContent = `${p}%`;
    this.status.dataset.i18n = key;
    this.status.textContent = t(key);
  }
}
