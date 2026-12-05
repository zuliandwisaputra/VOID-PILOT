/**
 * Konstanta dunia & gameplay VOID PILOT. Skala: 1 unit = 1 meter.
 * Black hole KALA berada di origin dunia.
 */

/** Palet warna resmi dari PRD (bagian "Palet warna"). */
export const PALETTE = {
  space: '#000000',
  diskCore: '#FFE9C4',
  diskMain: '#FF8A2A',
  diskEdge: '#B8320D',
  nebulaBlue: '#2A6BFF',
  nebulaPurple: '#7B3FE4',
  engine: '#2AD4FF',
  hud: '#9FE8FF',
} as const;

/** Black hole KALA. */
export const BLACK_HOLE = {
  /** Radius Schwarzschild dalam meter dunia. Shader bekerja dalam satuan Rs. */
  rs: 1000,
  /** Radius dalam piringan akresi (ISCO = 3 Rs untuk Schwarzschild). */
  diskInner: 3.0,
  /** Radius luar piringan, satuan Rs. */
  diskOuter: 15.0,
  /** Kemiringan default piringan (derajat) terhadap bidang XZ dunia. */
  diskTiltDeg: 0,
  /** Kecerahan piringan (pengali emisi HDR). */
  diskBrightness: 0.62,
  /** Kekuatan Doppler beaming 0..1. */
  doppler: 0.85,
  /** Kecepatan rotasi animasi piringan. */
  diskSpeed: 1.0,
} as const;

/** Misi: jarak (dalam Rs) yang menandai pergantian fase. */
export const MISSION = {
  startDistanceRs: 70,
  /** Posisi awal sedikit di atas bidang piringan supaya piringan terlihat miring tipis. */
  startHeightRs: 2.6,
  phase2DistanceRs: 34,
  phase3DistanceRs: 12,
  /** Durasi target fase 3 (detik) — adegan sinematik. */
  phase3Seconds: 60,
  /** Durasi briefing (detik). */
  briefingSeconds: 15,
  /** Jarak terdekat yang boleh ditempuh fisika biasa sebelum sinematik mengambil alih. */
  horizonRs: 1.0,
} as const;

/** Model penerbangan pesawat. */
export const SHIP = {
  minSpeed: 60,
  cruiseSpeed: 200,
  maxSpeed: 340,
  boostMultiplier: 1.65,
  /** m/s² perubahan target kecepatan saat W/S ditekan. */
  throttleRate: 110,
  /** Respon kecepatan aktual terhadap target (1/detik). */
  speedResponse: 1.6,
  /** Sensitivitas mouse dasar (radian per piksel). */
  mouseSensitivity: 0.0022,
  maxPitchRate: 1.6,
  maxYawRate: 1.3,
  maxRollRate: 2.4,
  /** Redaman kecepatan sudut (1/detik). */
  angularDamping: 6.0,
  /** Seberapa cepat vektor kecepatan mengikuti arah hidung (grip). */
  grip: 2.4,
  /** Radius tabrakan pesawat (bounding sphere), meter. */
  radius: 6.5,
  /** Energi terpakai per detik saat boost (0..1). */
  boostDrain: 0.16,
  /** Regenerasi energi pasif per detik. */
  energyRegen: 0.012,
} as const;

export const GRAVITY = {
  /** Percepatan gravitasi (m/s²) pada jarak referensi. */
  accelAtRef: 7.0,
  referenceRs: 34,
  /** Batas atas supaya tetap bisa dimainkan. */
  maxAccel: 42,
} as const;

export const DAMAGE = {
  min: 0.1,
  max: 0.35,
  /** Detik kebal setelah tabrakan. */
  invulnerable: 0.6,
} as const;

export const CAMERA = {
  fov: 62,
  near: 0.5,
  far: 40_000,
  chaseDistance: 24,
  chaseHeight: 6.5,
  boostFovKick: 10,
} as const;

/** VOID BENCH. */
export const BENCH = {
  durationSeconds: 90,
  segments: 3,
  warmupSeconds: 3,
  seed: 2187,
} as const;

/** Kunci localStorage. */
export const STORAGE_KEYS = {
  settings: 'voidpilot.settings.v1',
  benchHistory: 'voidpilot.bench.v1',
  bestScore: 'voidpilot.best.v1',
} as const;
