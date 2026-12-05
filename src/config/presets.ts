/**
 * Preset grafis VOID PILOT.
 *
 * SEMUA angka kualitas grafis ada di file ini (aturan CLAUDE.md). Angka utama
 * diambil langsung dari tabel "Preset grafis dan mode benchmark" di docs/PRD.md;
 * angka turunan (mis. jumlah oktaf noise) diberi komentar supaya mudah disetel
 * ulang setelah diuji di laptop.
 */

export type PresetId = 'low' | 'medium' | 'high' | 'ultra' | 'insane';

export const PRESET_ORDER: readonly PresetId[] = ['low', 'medium', 'high', 'ultra', 'insane'];

export interface BloomConfig {
  /** Kekuatan bloom. */
  intensity: number;
  /** Jumlah level mipmap blur (makin banyak = makin lebar & halus). */
  levels: number;
  /** Radius sebaran mipmap blur 0..1. */
  radius: number;
  /** Ambang luminans sebelum bersinar. */
  threshold: number;
  /** Insane: tambah bloom kedua yang sangat lebar (multi-pass). */
  multiPass: boolean;
}

export interface GraphicsPreset {
  id: PresetId;
  label: string;

  // ── Angka dari tabel PRD ────────────────────────────────────────────────
  /** Skala resolusi relatif terhadap resolusi layar (1.25 = supersampling). */
  resolutionScale: number;
  /** Langkah raymarch lensing maksimum per piksel. */
  lensingSteps: number;
  /** Jumlah asteroid (instancing). */
  asteroidCount: number;
  /** Jumlah partikel debris. */
  debrisCount: number;
  /** Resolusi shadow map, 0 = bayangan mati. */
  shadowMapSize: number;
  /** Insane: soft shadow (PCF soft). */
  softShadows: boolean;
  bloom: BloomConfig;
  filmGrain: boolean;
  chromaticAberration: boolean;
  motionBlur: boolean;
  /** Faktor skor VOID BENCH. */
  benchmarkFactor: number;

  // ── Angka turunan (bukan dari tabel, tapi ikut preset) ─────────────────
  /** Skala resolusi pass lensing terhadap buffer utama. PRD: preset rendah = setengah resolusi. */
  lensingScale: number;
  /** Oktaf noise fbm piringan akresi. */
  diskOctaves: number;
  /** Resolusi per sisi cubemap langit (dirender sekali saat loading). */
  skyResolution: number;
  /** Resolusi cubemap environment dinamis (pantulan black hole di pesawat), 0 = statis. */
  envResolution: number;
  /** Detik antar-update environment dinamis. */
  envInterval: number;
  /** MSAA sampel pada framebuffer utama (selain SMAA). */
  msaa: number;
  /** Jarak (relatif terhadap radius) untuk ganti ke LOD asteroid kasar. Makin besar = makin lama detail. */
  asteroidLodBias: number;
  /** Jumlah partikel jejak mesin. */
  trailParticles: number;
  /** Resolusi tekstur batu asteroid (dibuat di GPU saat loading). */
  rockTextureSize: number;
}

/** Porsi `asteroidCount` untuk lapisan batu raksasa jauh (sisanya lapisan dekat). */
export const ASTEROID_FAR_SHARE = 0.15;

export const PRESETS: Record<PresetId, GraphicsPreset> = {
  low: {
    id: 'low',
    label: 'Low',
    resolutionScale: 0.6,
    lensingSteps: 64,
    asteroidCount: 800,
    debrisCount: 2_000,
    shadowMapSize: 0,
    softShadows: false,
    bloom: { intensity: 0.9, levels: 5, radius: 0.6, threshold: 0.9, multiPass: false }, // Ringan
    filmGrain: false,
    chromaticAberration: false,
    motionBlur: false,
    benchmarkFactor: 0.5,
    lensingScale: 0.5,
    diskOctaves: 3,
    skyResolution: 1024,
    envResolution: 0,
    envInterval: 0,
    msaa: 0,
    asteroidLodBias: 40,
    trailParticles: 700,
    rockTextureSize: 512,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    resolutionScale: 0.8,
    lensingSteps: 128,
    asteroidCount: 2_000,
    debrisCount: 10_000,
    shadowMapSize: 1024,
    softShadows: false,
    bloom: { intensity: 1.1, levels: 7, radius: 0.72, threshold: 0.85, multiPass: false }, // Standar
    filmGrain: true,
    chromaticAberration: false,
    motionBlur: false,
    benchmarkFactor: 0.75,
    lensingScale: 0.5,
    diskOctaves: 4,
    skyResolution: 1024,
    envResolution: 64,
    envInterval: 2.0,
    msaa: 0,
    asteroidLodBias: 60,
    trailParticles: 1_600,
    rockTextureSize: 1024,
  },
  high: {
    id: 'high',
    label: 'High',
    resolutionScale: 1.0,
    lensingSteps: 200,
    asteroidCount: 5_000,
    debrisCount: 30_000,
    shadowMapSize: 2048,
    softShadows: false,
    bloom: { intensity: 1.1, levels: 7, radius: 0.72, threshold: 0.85, multiPass: false }, // Standar
    filmGrain: true,
    chromaticAberration: true,
    motionBlur: false,
    benchmarkFactor: 1.0,
    lensingScale: 1.0,
    diskOctaves: 5,
    skyResolution: 2048,
    envResolution: 128,
    envInterval: 1.0,
    msaa: 0,
    asteroidLodBias: 80,
    trailParticles: 3_000,
    rockTextureSize: 1024,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    resolutionScale: 1.0,
    lensingSteps: 320,
    asteroidCount: 10_000,
    debrisCount: 80_000,
    shadowMapSize: 4096,
    softShadows: false,
    bloom: { intensity: 1.25, levels: 8, radius: 0.8, threshold: 0.8, multiPass: false }, // Penuh
    filmGrain: true,
    chromaticAberration: true,
    motionBlur: true,
    benchmarkFactor: 1.5,
    lensingScale: 1.0,
    diskOctaves: 6,
    skyResolution: 2048,
    envResolution: 128,
    envInterval: 0.5,
    msaa: 4,
    asteroidLodBias: 110,
    trailParticles: 5_000,
    rockTextureSize: 2048,
  },
  insane: {
    id: 'insane',
    label: 'Insane',
    resolutionScale: 1.25,
    lensingSteps: 512,
    asteroidCount: 25_000,
    debrisCount: 200_000,
    shadowMapSize: 4096,
    softShadows: true,
    bloom: { intensity: 1.3, levels: 9, radius: 0.85, threshold: 0.78, multiPass: true }, // Penuh, multi-pass
    filmGrain: true,
    chromaticAberration: true,
    motionBlur: true,
    benchmarkFactor: 2.2,
    lensingScale: 1.0,
    diskOctaves: 7,
    skyResolution: 2048,
    envResolution: 256,
    envInterval: 0.25,
    msaa: 4,
    asteroidLodBias: 160,
    trailParticles: 9_000,
    rockTextureSize: 2048,
  },
};

export function getPreset(id: PresetId): GraphicsPreset {
  return PRESETS[id];
}

export function isPresetId(value: unknown): value is PresetId {
  return typeof value === 'string' && (PRESET_ORDER as readonly string[]).includes(value);
}

/** Preset yang dicoba oleh deteksi otomatis (Insane sengaja tidak, karena untuk stress test). */
export const AUTO_DETECT_ORDER: readonly PresetId[] = ['low', 'medium', 'high', 'ultra'];
/** Target FPS deteksi otomatis (PRD: pilih preset yang mencapai 60 FPS). */
export const AUTO_DETECT_TARGET_FPS = 57; // 60 dengan toleransi jitter vsync
/** Lama total tes deteksi otomatis, detik. */
export const AUTO_DETECT_SECONDS = 5;

/**
 * Photo mode: screenshot dirender ulang di resolusi lebih tinggi (di semua preset).
 * Sisi terpanjang gambar dibidik `targetLongSide` piksel (4K), dengan pengali resolusi
 * sementara maksimum `maxExtraScale` supaya GPU lemah tidak kehabisan memori.
 */
export const PHOTO = {
  targetLongSide: 3840,
  maxExtraScale: 3,
  /** Frame yang dirender di resolusi tinggi sebelum diambil (efek temporal sempat menyesuaikan). */
  settleFrames: 2,
} as const;
