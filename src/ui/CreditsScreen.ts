import { Screen, h, focusFirst } from './dom';
import { getLanguage } from './i18n';

type Text = { id: string; en: string };

interface Credit {
  who: Text;
  what: Text;
  url?: string;
}

const same = (s: string): Text => ({ id: s, en: s });

/** Daftar kredit & lisensi semua aset/pustaka (PRD: hanya CC0/CC-BY, semua dicatat di sini). */
export const CREDITS: Credit[] = [
  {
    who: { id: 'Desain & pengembangan', en: 'Design & development' },
    what: same('Zulian Dwi Saputra · VOID PILOT, 2026.'),
  },
  {
    who: { id: 'Model pesawat', en: 'Ship model' },
    what: {
      id: 'Dibuat sendiri di Blender lewat skrip Python (tools/blender/build_ship.py), diekspor GLB + Draco.',
      en: 'Built in Blender from a Python script (tools/blender/build_ship.py), exported as GLB + Draco.',
    },
  },
  {
    who: { id: 'Langit, nebula, black hole', en: 'Sky, nebulae, black hole' },
    what: {
      id: 'Prosedural, shader GLSL buatan sendiri: lensing Schwarzschild, piringan akresi, Bima Sakti.',
      en: 'Procedural, hand-written GLSL: Schwarzschild lensing, accretion disk, Milky Way.',
    },
  },
  {
    who: { id: 'Tekstur asteroid', en: 'Asteroid textures' },
    what: {
      id: 'Prosedural (noise fbm + kawah), dibuat di GPU saat loading. Tanpa file tekstur pihak ketiga.',
      en: 'Procedural (fbm noise + craters), baked on the GPU while loading. No third-party texture files.',
    },
  },
  {
    who: same('Audio'),
    what: {
      id: 'Seluruhnya prosedural lewat Web Audio API (osilator, noise, convolution reverb). Tanpa sampel pihak ketiga.',
      en: 'Fully procedural with the Web Audio API (oscillators, noise, convolution reverb). No third-party samples.',
    },
  },
  {
    who: same('Orbitron'),
    what: same('Matt McInerney · SIL Open Font License 1.1, via Fontsource.'),
    url: 'https://fonts.google.com/specimen/Orbitron',
  },
  {
    who: same('JetBrains Mono'),
    what: same('JetBrains · SIL Open Font License 1.1, via Fontsource.'),
    url: 'https://fonts.google.com/specimen/JetBrains+Mono',
  },
  { who: same('three.js'), what: { id: 'Mesin 3D, lisensi MIT.', en: '3D engine, MIT license.' }, url: 'https://threejs.org' },
  {
    who: same('postprocessing (pmndrs)'),
    what: { id: 'Bloom, SMAA, tone mapping. Lisensi Zlib.', en: 'Bloom, SMAA, tone mapping. Zlib license.' },
    url: 'https://github.com/pmndrs/postprocessing',
  },
  { who: same('lil-gui · stats-gl'), what: { id: 'Alat debug, lisensi MIT.', en: 'Debug tools, MIT license.' } },
  {
    who: same('Draco'),
    what: { id: 'Kompresi geometri Google, Apache 2.0.', en: 'Google geometry compression, Apache 2.0.' },
    url: 'https://google.github.io/draco/',
  },
  {
    who: same('glTF Transform'),
    what: { id: 'Pipeline kompresi model pesawat (Draco), lisensi MIT.', en: 'Ship model compression pipeline (Draco), MIT license.' },
    url: 'https://gltf-transform.dev',
  },
  {
    who: { id: 'Dasar ilmiah', en: 'Science' },
    what: {
      id: 'Lensing mengikuti persamaan geodesik foton Schwarzschild; suhu piringan mengikuti profil Shakura–Sunyaev.',
      en: 'Lensing follows the Schwarzschild photon geodesic equation; disk temperature follows the Shakura–Sunyaev profile.',
    },
  },
];

export class CreditsScreen extends Screen {
  private readonly list: HTMLElement;

  constructor(onBack: () => void) {
    super('modal');
    this.list = h('div', { class: 'credits-list', attrs: { 'data-testid': 'credits-list' } });
    this.el.append(
      h(
        'div',
        { class: 'panel solid credits-panel', attrs: { role: 'dialog', 'aria-labelledby': 'credits-title', 'data-testid': 'credits' } },
        h('h2', { i18n: 'credits.title', attrs: { id: 'credits-title' } }),
        this.list,
        h('div', { class: 'actions btn-row' }, h('button', { class: 'btn', i18n: 'credits.back', attrs: { 'data-testid': 'credits-back' }, on: { click: onBack } })),
      ),
    );
  }

  /** Isi daftar sesuai bahasa aktif (dibangun ulang setiap kali dibuka). */
  private render(): void {
    const lang = getLanguage();
    this.list.replaceChildren(
      ...CREDITS.map((c) => {
        const what = h('div', { class: 'what', text: c.what[lang] });
        if (c.url) what.append(' ', h('a', { text: c.url.replace(/^https:\/\//, ''), attrs: { href: c.url, target: '_blank', rel: 'noopener' } }));
        return h('div', {}, h('div', { class: 'who', text: c.who[lang] }), what);
      }),
    );
  }

  protected override onShow(): void {
    this.render();
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
