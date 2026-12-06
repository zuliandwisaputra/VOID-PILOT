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

/**
 * Dilatasi waktu (gameplay). Rumus Schwarzschild √(1 − Rs/r) dengan jarak
 * efektif r' = 1 + (r − 1) / radiusScale, supaya perlambatan sudah terasa di
 * Fase 2 dan "membeku" di horizon. Mengatur jam misi, partikel, dan nada audio.
 */
export const DILATION = {
  radiusScale: 3,
} as const;

/** Fase 3: tarikan menuju horizon & adegan sinematik penutup (detik nyata). */
export const HORIZON = {
  /** Jarak (Rs) saat kendali diambil alih dan sinematik dimulai. */
  cinematicRs: 3.4,
  /** Batas waktu Fase 3 sebelum sinematik dipaksa mulai (pemain menjauh terus). */
  failsafeSeconds: 75,
  /** Laju belok otomatis maksimum ke arah KALA saat kendali hilang (rad/s). */
  captureRate: 1.6,
  /** Konstanta waktu pendekatan eksponensial ke horizon (pengamat jauh: r − Rs ∝ e^(−t/τ)). */
  tau: 2.6,
  /** Waktu pergantian shot kamera. */
  shotB: 5.4,
  shotC: 10.2,
  /** Layar memutih: mulai, penuh, lalu layar hasil. */
  whiteStart: 11.4,
  whiteFull: 14.4,
  end: 15.4,
  /** Lama layar putih memudar ke pemandangan KALA di belakang layar hasil. */
  revealSeconds: 2.6,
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

/**
 * Sabuk asteroid (gameplay). Kepadatan tetap sama di semua preset supaya
 * tingkat kesulitan adil; preset hanya menentukan seberapa jauh asteroid
 * terlihat (jumlah instance dibagi kepadatan = volume pandang).
 */
export const ASTEROIDS = {
  /** Asteroid per m³ di bagian sabuk terpadat (lapisan dekat). */
  nearDensity: 1.2e-7,
  /** Radius asteroid lapisan dekat (meter), distribusi Pareto: banyak kecil, sedikit besar. */
  nearMinRadius: 4,
  nearMaxRadius: 90,
  nearPareto: 2.3,
  /** Lapisan jauh: batu raksasa yang memberi kedalaman pemandangan. */
  farDensity: 4.4e-11,
  farMinRadius: 60,
  farMaxRadius: 520,
  farPareto: 2.2,
  /** Batas sisi kotak lapisan jauh (meter), < jarak far kamera. */
  maxFarBox: 36_000,
  /** Area kosong di sekitar titik awal misi (meter). */
  spawnClearRadius: 650,
  /** Kecepatan orbit debris (m/s) pada 70 Rs; naik ∝ r^-1.5 mendekati KALA. */
  orbitSpeed: 9,
  /** Asteroid lebih kecil dari ini hancur saat ditabrak (meter). */
  breakableRadius: 9,
} as const;

/** Sel energi berisi data. */
export const CELLS = {
  count: 36,
  /** Rentang jarak penempatan (Rs). */
  fromRs: 67,
  toRs: 13.5,
  /** Radius visual inti (meter) dan radius ambil (meter, ramah arcade). */
  radius: 2.6,
  pickupRadius: 34,
  /** Energi yang diisi per sel (0..1). */
  energy: 0.3,
  /** Data per sel (TB), naik makin dekat KALA. */
  dataMin: 96,
  dataMax: 320,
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
  chaseDistance: 28,
  chaseHeight: 7,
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
