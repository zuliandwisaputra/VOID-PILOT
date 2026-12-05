import { h } from './dom';
import { fmt } from './i18n';

/** Penghitung FPS kecil di pojok kanan atas (di luar HUD game). */
export class FpsBadge {
  readonly el: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly ms: HTMLElement;
  private enabled = true;
  private suppressed = false;

  constructor() {
    this.fps = h('span', { class: 'value', text: '--' });
    this.ms = h('span', { class: 'value', text: '--' });
    this.el = h(
      'div',
      { class: 'fps-badge', attrs: { 'data-testid': 'fps' } },
      this.fps,
      h('span', { class: 'label', text: ' FPS · ' }),
      this.ms,
      h('span', { class: 'label', text: ' ms' }),
    );
    Object.assign(this.el.style, {
      position: 'absolute',
      top: '14px',
      right: '18px',
      fontSize: '12px',
      zIndex: '30',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.sync();
  }

  /** Disembunyikan saat HUD game menampilkan FPS sendiri. */
  setSuppressed(on: boolean): void {
    this.suppressed = on;
    this.sync();
  }

  private sync(): void {
    this.el.style.display = this.enabled && !this.suppressed ? '' : 'none';
  }

  update(fps: number, ms: number): void {
    if (this.el.style.display === 'none') return;
    this.fps.textContent = fmt(fps, 0);
    this.ms.textContent = fmt(ms, 1);
  }
}
