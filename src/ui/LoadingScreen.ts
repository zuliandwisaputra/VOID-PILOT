import { Screen, h } from './dom';
import { t, type StringKey } from './i18n';

const SVG = 'http://www.w3.org/2000/svg';
/** Jari-jari photon ring (unit viewBox) & kelilingnya untuk stroke-dashoffset. */
const RING_R = 47;
const RING_LEN = 2 * Math.PI * RING_R;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/**
 * Layar loading: KALA kecil yang "terbentuk" seiring kemajuan. Photon ring
 * terisi sebagai progress bar melingkar, piringan akresi makin panas (merah →
 * oranye → putih-kuning), lalu wordmark, tagline, dan langkah yang sedang
 * dikerjakan.
 */
export class LoadingScreen extends Screen {
  private readonly ring: SVGCircleElement;
  private readonly status: HTMLElement;
  private readonly pct: HTMLElement;
  private readonly mark: HTMLElement;

  constructor() {
    super('loading');
    this.el.dataset.testid = 'loading';
    const s = svg('svg', { viewBox: '0 0 240 160', class: 'loading-kala', 'aria-hidden': 'true' });
    const defs = svg('defs', {});
    const disk = svg('linearGradient', { id: 'ld-disk', x1: '0', x2: '1', y1: '0', y2: '0' });
    for (const [o, c, a] of [
      ['0', '#b8320d', '0'],
      ['0.18', '#ff8a2a', '0.85'],
      ['0.5', '#ffe9c4', '1'],
      ['0.82', '#ff8a2a', '0.85'],
      ['1', '#b8320d', '0'],
    ]) {
      disk.append(svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }));
    }
    const ringGrad = svg('linearGradient', { id: 'ld-ring', x1: '0', x2: '1', y1: '1', y2: '0' });
    ringGrad.append(svg('stop', { offset: '0', 'stop-color': '#ff8a2a' }), svg('stop', { offset: '1', 'stop-color': '#ffe9c4' }));
    const blur = svg('filter', { id: 'ld-glow', x: '-50%', y: '-50%', width: '200%', height: '200%' });
    blur.append(svg('feGaussianBlur', { stdDeviation: '3.2' }));
    defs.append(disk, ringGrad, blur);

    // Piringan: setengah belakang (di balik bayangan), lalu bayangan, lalu setengah depan.
    const diskBack = svg('g', { class: 'ld-disk ld-disk-back' });
    diskBack.append(
      svg('path', { d: 'M8 80 A112 15 0 0 1 232 80', stroke: 'url(#ld-disk)', 'stroke-width': 7, fill: 'none', filter: 'url(#ld-glow)' }),
      svg('path', { d: 'M8 80 A112 15 0 0 1 232 80', stroke: 'url(#ld-disk)', 'stroke-width': 2.2, fill: 'none' }),
    );
    // Lensing: sisi belakang piringan terlihat melengkung di atas (tebal) dan di bawah (tipis) bayangan.
    const lensed = svg('g', { class: 'ld-disk ld-lensed' });
    lensed.append(
      svg('path', { d: 'M58 80 A62 60 0 0 1 182 80', stroke: 'url(#ld-disk)', 'stroke-width': 6, fill: 'none', filter: 'url(#ld-glow)' }),
      svg('path', { d: 'M58 80 A62 60 0 0 1 182 80', stroke: 'url(#ld-disk)', 'stroke-width': 1.6, fill: 'none' }),
      svg('path', { d: 'M68 80 A52 50 0 0 0 172 80', stroke: 'url(#ld-disk)', 'stroke-width': 1.2, fill: 'none', opacity: 0.7 }),
    );
    const track = svg('circle', { cx: 120, cy: 80, r: RING_R, fill: 'none', stroke: 'rgba(159,232,255,0.14)', 'stroke-width': 1 });
    this.ring = svg('circle', {
      class: 'ld-ring',
      cx: 120,
      cy: 80,
      r: RING_R,
      fill: 'none',
      stroke: 'url(#ld-ring)',
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
      'stroke-dasharray': RING_LEN.toFixed(2),
      'stroke-dashoffset': RING_LEN.toFixed(2),
      transform: 'rotate(-90 120 80)',
    });
    const shadow = svg('circle', { cx: 120, cy: 80, r: 43, fill: '#000' });
    const diskFront = svg('g', { class: 'ld-disk ld-disk-front' });
    diskFront.append(
      svg('path', { d: 'M8 80 A112 15 0 0 0 232 80', stroke: 'url(#ld-disk)', 'stroke-width': 8, fill: 'none', filter: 'url(#ld-glow)' }),
      svg('path', { d: 'M8 80 A112 15 0 0 0 232 80', stroke: 'url(#ld-disk)', 'stroke-width': 2.6, fill: 'none' }),
    );
    s.append(defs, diskBack, lensed, track, this.ring, shadow, diskFront);

    this.status = h('span', { i18n: 'loading.title' });
    this.pct = h('span', { class: 'value', text: '0%' });
    this.mark = h('div', { class: 'loading-mark' }, s);
    this.el.append(
      h(
        'div',
        { class: 'loading-inner' },
        this.mark,
        h('h1', { class: 'wordmark' }, 'VOID', h('span', { text: 'PILOT' })),
        h('p', { class: 'tagline', i18n: 'app.tagline' }),
        h('div', { class: 'loading-status', attrs: { role: 'status', 'aria-live': 'polite' } }, this.status, this.pct),
      ),
    );
  }

  set(progress: number, key: StringKey): void {
    const p = Math.min(1, Math.max(0, progress));
    const pct = Math.round(p * 100);
    this.ring.style.strokeDashoffset = (RING_LEN * (1 - p)).toFixed(2);
    // Piringan makin panas & terang seiring kemajuan.
    this.mark.style.setProperty('--heat', p.toFixed(3));
    this.el.classList.toggle('is-ready', p >= 1);
    this.pct.textContent = `${pct}%`;
    this.status.dataset.i18n = key;
    this.status.textContent = t(key);
  }
}
