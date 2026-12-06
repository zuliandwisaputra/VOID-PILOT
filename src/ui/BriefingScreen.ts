import { Screen, h } from './dom';
import { t } from './i18n';

/**
 * Briefing misi: teks yang muncul seperti diketik (±15 detik), bisa dilewati
 * dengan Spasi / Enter / klik. Waktu dijalankan oleh GameScene (dt game)
 * supaya ikut jeda dan deterministik di tes.
 */
export class BriefingScreen extends Screen {
  private readonly text: HTMLElement;
  private readonly caret: HTMLElement;
  private readonly bar: HTMLElement;
  private full = '';
  private shown = -1;
  /** Dipanggil saat pemain melewati briefing dengan klik. */
  onSkip: (() => void) | null = null;

  constructor() {
    super('briefing passthrough');
    this.text = h('span');
    this.caret = h('span', { class: 'caret' });
    this.bar = h('i');
    this.el.append(
      h(
        'div',
        { class: 'briefing-inner', attrs: { 'data-testid': 'briefing' } },
        h('div', { class: 'kicker', i18n: 'briefing.kicker' }),
        h('div', { class: 'tx' }, this.text, this.caret),
        h(
          'div',
          { class: 'meta' },
          h('div', { class: 'bar' }, this.bar),
          h('button', { class: 'skip interactive', i18n: 'briefing.skip', attrs: { 'data-testid': 'briefing-skip' }, on: { click: () => this.onSkip?.() } }),
        ),
      ),
    );
  }

  /** Mulai dari awal (teks sesuai bahasa saat ini). */
  start(): void {
    this.full = t('briefing.text');
    this.shown = -1;
    this.text.textContent = '';
    this.bar.style.width = '0%';
  }

  /**
   * @param progress 0..1 waktu briefing yang sudah berjalan
   * @param typeFraction bagian waktu yang dipakai untuk mengetik (sisanya jeda baca)
   */
  setProgress(progress: number, typeFraction = 0.82): void {
    const n = Math.min(this.full.length, Math.floor((progress / typeFraction) * this.full.length));
    if (n !== this.shown) {
      this.text.textContent = this.full.slice(0, n);
      this.shown = n;
    }
    this.bar.style.width = `${(Math.min(1, progress) * 100).toFixed(1)}%`;
  }
}
