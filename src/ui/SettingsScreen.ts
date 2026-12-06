import { PRESETS, PRESET_ORDER, type PresetId } from '../config/presets';
import type { Capabilities } from '../core/Capabilities';
import type { Language, Settings, SettingsData } from '../core/Settings';
import { Screen, h, focusFirst } from './dom';
import { t, type StringKey } from './i18n';

export interface SettingsHost {
  settings: Settings;
  caps: Capabilities;
  resolutionText(): string;
  setPreset(id: PresetId): void;
  runAutoDetect(): Promise<void>;
}

/** Layar Pengaturan: preset grafis (+ nama GPU), kontrol, audio, bahasa. */
export class SettingsScreen extends Screen {
  private readonly body: HTMLElement;
  private onBack: () => void = () => {};
  private detecting = false;

  constructor(private readonly host: SettingsHost) {
    super('modal');
    this.body = h('div');
    this.el.append(
      h(
        'div',
        { class: 'panel solid', attrs: { role: 'dialog', 'aria-labelledby': 'settings-title', 'data-testid': 'settings' } },
        h('h2', { i18n: 'settings.title', attrs: { id: 'settings-title' } }),
        this.body,
        h('div', { class: 'actions btn-row' }, h('button', { class: 'btn', i18n: 'settings.back', attrs: { 'data-testid': 'settings-back' }, on: { click: () => this.onBack() } })),
      ),
    );
    host.settings.on('change', () => {
      if (this.visible) this.render();
    });
  }

  open(onBack: () => void): void {
    this.onBack = onBack;
    this.render();
    this.show();
    requestAnimationFrame(() => focusFirst(this.el));
  }

  private render(): void {
    const s = this.host.settings;
    const preset = s.get('preset');
    const seg = h('div', { class: 'segmented', attrs: { role: 'group', 'aria-label': t('settings.preset') } });
    for (const id of PRESET_ORDER) {
      seg.append(
        h('button', {
          class: id === 'insane' ? 'insane' : '',
          text: PRESETS[id].label,
          attrs: { 'aria-pressed': String(id === preset), 'data-testid': `preset-${id}` },
          on: { click: () => this.host.setPreset(id) },
        }),
      );
    }
    const autoBtn = h('button', {
      class: 'btn',
      text: this.detecting ? t('settings.autoRunning') : t('settings.autoRun'),
      attrs: { 'data-testid': 'settings-autodetect' },
      on: {
        click: async () => {
          if (this.detecting) return;
          this.detecting = true;
          this.render();
          try {
            await this.host.runAutoDetect();
          } finally {
            this.detecting = false;
            if (this.visible) this.render();
          }
        },
      },
    });

    this.body.replaceChildren(
      h('h3', { i18n: 'settings.graphics' }),
      this.field('settings.preset', seg, `settings.presetNote.${preset}` as StringKey),
      this.field('settings.auto', autoBtn),
      this.field('settings.gpu', h('div', { class: 'readout', text: this.host.caps.gpu, attrs: { 'data-testid': 'gpu-name' } })),
      this.field('settings.browser', h('div', { class: 'readout', text: this.host.caps.browser })),
      this.field('settings.resolution', h('div', { class: 'readout', text: this.host.resolutionText() })),
      this.field('settings.showFps', this.toggle('showFps')),

      h('h3', { i18n: 'settings.controls' }),
      this.field('settings.sensitivity', this.slider('mouseSensitivity', 0.2, 3, 0.05)),
      this.field('settings.invertY', this.toggle('invertY')),
      this.field('settings.shake', this.slider('cameraShake', 0, 1.5, 0.05)),
      this.field('settings.skipBriefing', this.toggle('skipBriefing')),

      h('h3', { i18n: 'settings.audio' }),
      this.field('settings.master', this.slider('masterVolume', 0, 1, 0.01)),
      this.field('settings.ambient', this.slider('ambientVolume', 0, 1, 0.01)),
      this.field('settings.sfx', this.slider('sfxVolume', 0, 1, 0.01)),

      h('h3', { i18n: 'settings.language' }),
      this.field('settings.language', this.languagePicker(s.get('language'))),
    );
  }

  private field(labelKey: StringKey, control: HTMLElement, noteKey?: StringKey): HTMLElement {
    const label = h('span', { class: 'label', i18n: labelKey });
    const row = h('div', { class: 'field' }, label, control);
    if (noteKey) row.append(h('div', { class: 'note', i18n: noteKey }));
    return row;
  }

  private toggle(key: 'showFps' | 'invertY' | 'skipBriefing'): HTMLElement {
    const input = h('input', { class: 'toggle', attrs: { type: 'checkbox', 'aria-label': key } });
    input.checked = this.host.settings.get(key);
    input.addEventListener('change', () => this.host.settings.set(key, input.checked));
    return input;
  }

  private slider(key: keyof Pick<SettingsData, 'mouseSensitivity' | 'cameraShake' | 'masterVolume' | 'ambientVolume' | 'sfxVolume'>, min: number, max: number, step: number): HTMLElement {
    const input = h('input', { attrs: { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': key } });
    input.value = String(this.host.settings.get(key));
    input.addEventListener('input', () => this.host.settings.set(key, Number(input.value)));
    return input;
  }

  private languagePicker(current: Language): HTMLElement {
    const seg = h('div', { class: 'segmented' });
    const langs: [Language, string][] = [
      ['id', 'Indonesia'],
      ['en', 'English'],
    ];
    for (const [lang, label] of langs) {
      seg.append(
        h('button', {
          text: label,
          attrs: { 'aria-pressed': String(lang === current), 'data-testid': `lang-${lang}` },
          on: { click: () => this.host.settings.set('language', lang) },
        }),
      );
    }
    return seg;
  }
}
