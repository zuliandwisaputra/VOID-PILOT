import { Screen, h } from './dom';
import { t } from './i18n';

/**
 * Overlay photo mode: judul kecil + petunjuk kontrol di bawah layar, dan
 * kilatan + konfirmasi saat screenshot disimpan. HUD disembunyikan scene.
 */
export class PhotoScreen extends Screen {
  private readonly hint: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly flash: HTMLElement;
  private toastTimer = 0;

  constructor() {
    super('photo passthrough');
    this.el.dataset.testid = 'photo';
    this.flash = h('div', { class: 'photo-flash' });
    this.toast = h('div', { class: 'photo-toast', attrs: { role: 'status', 'aria-live': 'polite' } });
    this.hint = h('div', { class: 'photo-ui' }, h('strong', { i18n: 'photo.title' }), h('span', { i18n: 'photo.hint' }));
    this.el.append(this.flash, this.toast, this.hint);
  }

  /** Sembunyikan petunjuk selama gambar diambil. */
  setBusy(busy: boolean): void {
    this.el.classList.toggle('is-busy', busy);
  }

  /** Kilatan rana + toast "Screenshot disimpan (W×H)". */
  saved(width: number, height: number): void {
    this.flash.classList.remove('is-on');
    void this.flash.offsetWidth; // mulai ulang animasi
    this.flash.classList.add('is-on');
    this.toast.textContent = `${t('photo.saved')} · ${width}×${height}`;
    this.toast.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-on'), 2600);
  }

  protected override onHide(): void {
    window.clearTimeout(this.toastTimer);
    this.toast.classList.remove('is-on');
    this.el.classList.remove('is-busy');
  }
}
