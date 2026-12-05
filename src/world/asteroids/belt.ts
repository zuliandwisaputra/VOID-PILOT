import { ASTEROIDS, BLACK_HOLE, MISSION } from '../../config/constants';
import { fbm3, smoothstep } from './noise';

/** Hasil evaluasi zona sabuk di satu titik dunia. */
export interface BeltZone {
  /** Kepadatan relatif 0..~1.3 (dibandingkan ambang acak per asteroid). */
  density: number;
  /** Pengali ukuran: debris Fase 2 lebih kecil. */
  size: number;
  /** Pengali kecepatan putar: debris Fase 2 berputar cepat. */
  spin: number;
  /** 0..1 panas (retakan menyala oranye dekat piringan akresi). */
  heat: number;
}

const RS = BLACK_HOLE.rs;
const SPAWN_X = 0;
const SPAWN_Y = MISSION.startHeightRs * RS;
const SPAWN_Z = MISSION.startDistanceRs * RS;

/**
 * Peta sabuk asteroid KALA (satuan Rs, ρ = jarak horizontal ke sumbu KALA):
 * - Sabuk utama (Fase 1): ρ ≈ 36–74 Rs, tebal ±~6 Rs dari bidang piringan.
 * - Debris (Fase 2): ρ ≈ 13–34 Rs, lebih tipis, batu kecil berputar cepat
 *   dan makin panas mendekati piringan akresi.
 * - Gumpalan & lorong skala kilometer dari noise supaya tidak seragam.
 * - Area kosong di titik awal misi.
 */
export function beltZone(x: number, y: number, z: number, out: BeltZone): BeltZone {
  const rho = Math.hypot(x, z) / RS;
  const h = Math.abs(y) / RS;
  const belt = smoothstep(75, 66, rho) * smoothstep(32.5, 39, rho) * smoothstep(9, 4.2, h);
  const debris = smoothstep(11, 15, rho) * smoothstep(37, 31, rho) * smoothstep(6, 2.2, h) * 0.85;
  const n = fbm3(x / 3200 + 11.3, y / 3200, z / 3200, 3, 77);
  const clump = 0.3 + smoothstep(0.28, 0.68, n) * 1.05;
  const dx = x - SPAWN_X;
  const dy = y - SPAWN_Y;
  const dz = z - SPAWN_Z;
  const clear = smoothstep(ASTEROIDS.spawnClearRadius * 0.45, ASTEROIDS.spawnClearRadius, Math.sqrt(dx * dx + dy * dy + dz * dz));
  out.density = Math.max(belt, debris) * clump * clear;
  const t = smoothstep(31, 38, rho);
  out.size = 0.42 + 0.58 * t;
  out.spin = 5 - 4 * t;
  out.heat = smoothstep(25, 13.5, rho) * (1 - t);
  return out;
}

/** Kecepatan orbit debris (m/s) di jarak horizontal ρ (meter). */
export function orbitSpeed(rhoMeters: number): number {
  const rho = Math.max(8, rhoMeters / RS);
  return ASTEROIDS.orbitSpeed * Math.pow(70 / rho, 1.5);
}
