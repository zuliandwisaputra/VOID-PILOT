import { isPresetId, type PresetId } from '../config/presets';
import { STORAGE_KEYS } from '../config/constants';
import { Emitter } from './Events';

export type Language = 'id' | 'en';

export interface SettingsData {
  preset: PresetId;
  /** true jika preset dipilih oleh deteksi otomatis (bukan manual). */
  presetAuto: boolean;
  /** Sudah pernah menjalankan deteksi otomatis. */
  autoDetectDone: boolean;
  showFps: boolean;
  mouseSensitivity: number;
  invertY: boolean;
  masterVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  cameraShake: number;
  language: Language;
  skipBriefing: boolean;
}

export const DEFAULT_SETTINGS: SettingsData = {
  preset: 'medium',
  presetAuto: true,
  autoDetectDone: false,
  showFps: true,
  mouseSensitivity: 1,
  invertY: false,
  masterVolume: 0.8,
  ambientVolume: 0.8,
  sfxVolume: 0.9,
  cameraShake: 1,
  language: 'id',
  skipBriefing: false,
};

type SettingsEvents = { change: { key: keyof SettingsData; settings: SettingsData } };

/** Pengaturan pemain, disimpan di localStorage. */
export class Settings extends Emitter<SettingsEvents> {
  readonly data: SettingsData;

  constructor() {
    super();
    this.data = { ...DEFAULT_SETTINGS, ...Settings.load() };
    if (!isPresetId(this.data.preset)) this.data.preset = DEFAULT_SETTINGS.preset;
  }

  private static load(): Partial<SettingsData> {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      return raw ? (JSON.parse(raw) as Partial<SettingsData>) : {};
    } catch {
      return {};
    }
  }

  get<K extends keyof SettingsData>(key: K): SettingsData[K] {
    return this.data[key];
  }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    if (this.data[key] === value) return;
    this.data[key] = value;
    this.save();
    this.emit('change', { key, settings: this.data });
  }

  save(): void {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(this.data));
    } catch {
      /* mode privat / storage penuh: abaikan */
    }
  }
}
