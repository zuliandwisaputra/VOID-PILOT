import { GRAVITY } from '../config/constants';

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
 * Faktor dilatasi waktu Schwarzschild: laju jam pesawat dibanding pengamat
 * jauh, √(1 − Rs/r). 1 = normal, mendekati 0 di horizon.
 */
export function timeDilation(distanceRs: number): number {
  return Math.sqrt(Math.max(0, 1 - 1 / Math.max(distanceRs, 1.0001)));
}
