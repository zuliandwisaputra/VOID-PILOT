import { DILATION, GRAVITY } from '../config/constants';

/**
 * Percepatan gravitasi KALA (m/s²) di jarak `distanceRs` (Rs).
 * Mengikuti hukum kuadrat terbalik dari titik referensi, lalu dibatasi
 * (PRD: "kekuatannya dibatasi supaya game tetap bisa dimainkan").
 * Di luar 78 Rs tarikan diperkuat supaya pemain tidak tersesat menjauh.
 */
export function gravityAccel(distanceRs: number): number {
  const d = Math.max(distanceRs, 0.5);
  const base = GRAVITY.accelAtRef * (GRAVITY.referenceRs / d) ** 2;
  const leash = d > 78 ? (d - 78) * 6 : 0;
  return Math.min(GRAVITY.maxAccel, base + leash);
}

/**
 * Faktor dilatasi waktu: laju jam pesawat dibanding pengamat jauh,
 * √(1 − Rs/r') dengan jarak efektif r' = 1 + (r − 1) / k (lihat DILATION).
 * 1 = normal, mendekati 0 di horizon.
 */
export function timeDilation(distanceRs: number): number {
  const r = 1 + Math.max(distanceRs - 1, 1e-5) / DILATION.radiusScale;
  return Math.sqrt(1 - 1 / r);
}

/**
 * Kedekatan ke horizon 0..1 (skala log): 0 di luar 16 Rs, 1 di 1 Rs.
 * Dipakai untuk efek layar (redshift, chromatic aberration, guncangan) dan audio.
 */
export function horizonProximity(distanceRs: number): number {
  const r = Math.min(16, Math.max(1, distanceRs));
  return Math.log(16 / r) / Math.log(16);
}

/**
 * Radius sudut bayangan black hole dilihat dari jarak r (Rs), diukur dari
 * arah menuju pusat: sin α = (3√3/2)·√(1 − 1/r)/r; di dalam bola foton
 * (r < 1,5) bayangan menutupi lebih dari setengah langit.
 */
export function shadowAngle(r: number): number {
  const s = Math.min(1, ((3 * Math.sqrt(3)) / 2) * Math.sqrt(Math.max(0, 1 - 1 / r)) / r);
  const a = Math.asin(s);
  return r >= 1.5 ? a : Math.PI - a;
}
