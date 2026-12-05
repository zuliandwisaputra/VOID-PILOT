import { Screen, h, focusFirst } from './dom';

interface Credit {
  who: string;
  what: string;
  url?: string;
}

/** Daftar kredit & lisensi semua aset/pustaka (PRD: hanya CC0/CC-BY, semua dicatat di sini). */
export const CREDITS: Credit[] = [
  { who: 'Desain & pengembangan', what: 'Zulian Dwi Saputra — VOID PILOT, 2026.' },
  { who: 'Model pesawat', what: 'Dibuat sendiri di Blender 5.2 lewat skrip Python (tools/blender/build_ship.py), diekspor GLB + Draco.' },
  { who: 'Langit, nebula, black hole', what: 'Prosedural (shader GLSL buatan sendiri): lensing Schwarzschild, piringan akresi, Bima Sakti.' },
  { who: 'Tekstur asteroid', what: 'Prosedural (noise fbm + kawah), dibangkitkan saat loading. Tanpa file tekstur pihak ketiga.' },
  { who: 'Audio', what: 'Seluruhnya prosedural lewat Web Audio API (osilator, noise, convolution reverb). Tanpa sampel pihak ketiga.' },
  { who: 'Orbitron', what: 'Matt McInerney — SIL Open Font License 1.1, via Fontsource.', url: 'https://fonts.google.com/specimen/Orbitron' },
  { who: 'JetBrains Mono', what: 'JetBrains — SIL Open Font License 1.1, via Fontsource.', url: 'https://fonts.google.com/specimen/JetBrains+Mono' },
  { who: 'three.js', what: 'Mesin 3D — lisensi MIT.', url: 'https://threejs.org' },
  { who: 'postprocessing (pmndrs)', what: 'Bloom, SMAA, tone mapping — lisensi Zlib.', url: 'https://github.com/pmndrs/postprocessing' },
  { who: 'GSAP', what: 'Animasi kamera sinematik — GSAP Standard License (gratis).', url: 'https://gsap.com' },
  { who: 'lil-gui · stats-gl', what: 'Alat debug — lisensi MIT.' },
  { who: 'Draco', what: 'Kompresi geometri Google — Apache 2.0.', url: 'https://google.github.io/draco/' },
  { who: 'glTF Transform', what: 'Pipeline kompresi model pesawat (Draco) — lisensi MIT.', url: 'https://gltf-transform.dev' },
  { who: 'Inspirasi ilmiah', what: 'Lensing gravitasi mengikuti persamaan geodesik foton Schwarzschild; temperatur piringan mengikuti profil Shakura–Sunyaev.' },
];

export class CreditsScreen extends Screen {
  constructor(onBack: () => void) {
    super('modal');
    const list = h('div', { class: 'credits-list' });
    for (const c of CREDITS) {
      const what = h('div', { class: 'what', text: c.what });
      if (c.url) {
        what.append(' ', h('a', { text: c.url.replace(/^https:\/\//, ''), attrs: { href: c.url, target: '_blank', rel: 'noopener' } }));
      }
      list.append(h('div', {}, h('div', { class: 'who', text: c.who }), what));
    }
    this.el.append(
      h(
        'div',
        { class: 'panel solid', attrs: { role: 'dialog', 'aria-labelledby': 'credits-title' } },
        h('h2', { i18n: 'credits.title', attrs: { id: 'credits-title' } }),
        list,
        h('div', { class: 'actions btn-row' }, h('button', { class: 'btn', i18n: 'credits.back', on: { click: onBack } })),
      ),
    );
  }

  protected override onShow(): void {
    requestAnimationFrame(() => focusFirst(this.el));
  }
}
