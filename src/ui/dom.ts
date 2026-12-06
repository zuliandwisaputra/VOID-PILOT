import { t, type StringKey } from './i18n';

type Child = Node | string | null | undefined | false;

export interface ElProps {
  class?: string;
  text?: string;
  /** Kunci i18n: teks diisi otomatis & diperbarui saat bahasa diganti. */
  i18n?: StringKey;
  attrs?: Record<string, string>;
  style?: Partial<CSSStyleDeclaration>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>;
}

/** Pembuat elemen DOM kecil (tanpa framework). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: ElProps = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.i18n) {
    el.dataset.i18n = props.i18n;
    el.textContent = t(props.i18n);
  } else if (props.text !== undefined) {
    el.textContent = props.text;
  }
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) el.setAttribute(k, v);
  if (props.style) Object.assign(el.style, props.style);
  if (props.on) {
    for (const [type, fn] of Object.entries(props.on)) {
      el.addEventListener(type, fn as EventListener);
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

/** Base class untuk satu layar UI. */
export abstract class Screen {
  readonly el: HTMLElement;
  private _visible = false;

  constructor(className: string) {
    this.el = h('section', { class: `screen ${className}` });
    this.el.setAttribute('aria-hidden', 'true');
  }

  get visible(): boolean {
    return this._visible;
  }

  show(): void {
    if (this._visible) return;
    this._visible = true;
    this.el.classList.add('is-visible');
    this.el.setAttribute('aria-hidden', 'false');
    this.onShow();
  }

  hide(): void {
    if (!this._visible) return;
    this._visible = false;
    this.el.classList.remove('is-visible');
    this.el.setAttribute('aria-hidden', 'true');
    this.onHide();
  }

  protected onShow(): void {}
  protected onHide(): void {}
}

/** Fokus elemen interaktif pertama di layar (navigasi keyboard). */
export function focusFirst(root: HTMLElement): void {
  const el = root.querySelector<HTMLElement>('button, [tabindex="0"], input, select');
  el?.focus({ preventScroll: true });
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const cs = Math.floor((s * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${cs}`;
}
