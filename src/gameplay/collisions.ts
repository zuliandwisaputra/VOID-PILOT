import { MathUtils, Vector3 } from 'three';
import { ASTEROIDS, DAMAGE, SHIP } from '../config/constants';
import type { AsteroidHit } from '../world/asteroids/AsteroidField';
import type { Ship } from '../world/ship/Ship';

const _n = new Vector3();
const _rel = new Vector3();

export interface ImpactResult {
  /** Kerusakan hull (0..1). */
  damage: number;
  /** Kecepatan relatif saat benturan (m/s). */
  impactSpeed: number;
  /** Batu kecil hancur. */
  destroyed: boolean;
  /** Titik kontak di permukaan asteroid (dunia). */
  point: Vector3;
  /** Normal permukaan (keluar dari asteroid). */
  normal: Vector3;
}

const result: ImpactResult = { damage: 0, impactSpeed: 0, destroyed: false, point: new Vector3(), normal: new Vector3() };

/**
 * Respons tabrakan pesawat–asteroid (bounding sphere, PRD):
 * - Kerusakan 10–35% tergantung ukuran batu dan kecepatan relatif.
 * - Pesawat didorong keluar, kecepatan dipantulkan (elastisitas rendah) dan
 *   melambat, plus putaran acak supaya terasa "terbentur".
 * - Batu kecil hancur; batu besar memantulkan pesawat.
 */
export function resolveImpact(ship: Ship, hit: AsteroidHit): ImpactResult {
  _n.subVectors(ship.position, hit.center);
  let dist = _n.length();
  if (dist < 1e-3) {
    _n.copy(ship.forward).negate();
    dist = 1;
  } else {
    _n.divideScalar(dist);
  }
  _rel.subVectors(ship.velocity, hit.velocity);
  const vn = _rel.dot(_n);
  const impactSpeed = Math.max(Math.abs(vn), _rel.length() * 0.35);
  const sizeT = MathUtils.clamp((hit.radius - 4) / 45, 0, 1);
  const speedT = MathUtils.clamp((impactSpeed - 40) / 260, 0, 1);
  const damage = MathUtils.lerp(DAMAGE.min, DAMAGE.max, MathUtils.clamp(sizeT * 0.45 + speedT * 0.55, 0, 1));
  const destroyed = hit.radius < ASTEROIDS.breakableRadius;

  // Titik kontak & dorong keluar dari batu.
  result.point.copy(hit.center).addScaledVector(_n, hit.radius);
  if (!destroyed) {
    ship.position.copy(hit.center).addScaledVector(_n, hit.radius + SHIP.radius + 0.5);
    if (vn < 0) {
      // Pantulan: buang komponen menuju batu (+ sedikit memantul).
      ship.velocity.addScaledVector(_n, -vn * 1.35);
    }
  }
  ship.velocity.multiplyScalar(destroyed ? 0.82 : 0.6);
  ship.speed *= destroyed ? 0.85 : 0.55;
  // Hentakan rotasi.
  const kick = destroyed ? 0.9 : 2.2;
  ship.angularVelocity.x += (Math.random() - 0.5) * kick;
  ship.angularVelocity.y += (Math.random() - 0.5) * kick;
  ship.angularVelocity.z += (Math.random() - 0.5) * kick * 1.6;

  result.damage = damage;
  result.impactSpeed = impactSpeed;
  result.destroyed = destroyed;
  result.normal.copy(_n);
  return result;
}
