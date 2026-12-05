import { MISSION } from '../config/constants';

export interface ScoreInput {
  dataTB: number;
  /** Jarak terdekat ke KALA yang dicapai (Rs). */
  closestRs: number;
  collisions: number;
}

export interface ScoreResult {
  multiplier: number;
  bonus: number;
  total: number;
}

/**
 * Skor (PRD) = data terkumpul × pengali jarak terdekat ke horizon + bonus
 * tanpa tabrakan. Pengali naik tajam mendekati horizon (×1 di titik awal,
 * ×10 di 1 Rs).
 */
export function computeScore(s: ScoreInput): ScoreResult {
  const r = Math.min(Math.max(s.closestRs, 1), MISSION.startDistanceRs);
  const t = Math.log(MISSION.startDistanceRs / r) / Math.log(MISSION.startDistanceRs);
  const multiplier = Math.round((1 + 9 * t * t) * 100) / 100;
  const bonus = s.collisions === 0 ? 5000 : 0;
  return { multiplier, bonus, total: Math.round(s.dataTB * multiplier + bonus) };
}
