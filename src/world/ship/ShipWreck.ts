import { Box3, Color, MathUtils, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Material, type Mesh, type Object3D } from 'three';
import { Random } from '../../core/Random';
import type { BurstOptions, Effects } from '../particles/Effects';

interface Piece {
  obj: Object3D;
  /** Transform awal (ruang grup `exterior`). */
  pos0: Vector3;
  quat0: Quaternion;
  /** Pusat bagian di ruang lokal objek (pivot putaran). */
  localCenter: Vector3;
  /** Pusat bagian saat ini di ruang `exterior`. */
  center: Vector3;
  vel: Vector3;
  spinAxis: Vector3;
  spinRate: number;
  spin: Quaternion;
  size: number;
}

interface HeatedMaterial {
  mat: MeshStandardMaterial;
  emissive: Color;
  intensity: number;
}

const _v = new Vector3();
const _q = new Quaternion();
const _box = new Box3();
const _inv = new Matrix4();
const HOT = new Color(1.0, 0.32, 0.07);
const TRAIL_COLOR = new Color(1, 0.48, 0.16).multiplyScalar(4);
const TRAIL: BurstOptions = { count: 3, speedMin: 1, speedMax: 7, color: TRAIL_COLOR, whiteMix: 0.4, sizeMin: 0.25, sizeMax: 0.7, lifeMin: 0.35, lifeMax: 1.1, drag: 1.2 };
/** Jumlah bagian terbesar yang meninggalkan jejak api. */
const TRAIL_PIECES = 7;

/**
 * Pesawat yang hancur: setiap bagian model (badan, sayap, sirip, nozzle, …)
 * terlempar dengan kecepatan & putaran acak, lambung membara lalu mendingin,
 * dan bagian terbesar meninggalkan jejak percikan. Transform asli dipulihkan
 * saat respawn. Semua data disiapkan saat model dimuat (tanpa alokasi saat meledak).
 */
export class ShipWreck {
  active = false;
  private time = 0;
  private trailTimer = 0;
  private pieces: Piece[] = [];
  /** Indeks bagian urut dari terbesar. */
  private order: number[] = [];
  private heated: HeatedMaterial[] = [];
  private exterior: Object3D | null = null;
  private readonly rng = new Random(2187);

  /** Siapkan bagian dari grup `exterior` model (dipanggil saat model dipasang). */
  prepare(exterior: Object3D): void {
    if (this.active) this.reset();
    this.exterior = exterior;
    exterior.updateWorldMatrix(true, true);
    _inv.copy(exterior.matrixWorld).invert();
    this.pieces = [];
    const mats = new Set<Material>();
    for (const obj of exterior.children) {
      _box.setFromObject(obj);
      if (_box.isEmpty()) continue;
      const center = _box.getCenter(new Vector3()).applyMatrix4(_inv);
      const size = _box.getSize(_v).length() * 0.5;
      const localCenter = center
        .clone()
        .sub(obj.position)
        .applyQuaternion(_q.copy(obj.quaternion).invert())
        .divide(obj.scale);
      this.pieces.push({
        obj,
        pos0: obj.position.clone(),
        quat0: obj.quaternion.clone(),
        localCenter,
        center: center.clone(),
        vel: new Vector3(),
        spinAxis: new Vector3(0, 1, 0),
        spinRate: 0,
        spin: new Quaternion(),
        size,
      });
      obj.traverse((o) => {
        const m = (o as Mesh).material;
        if (m) for (const mm of Array.isArray(m) ? m : [m]) mats.add(mm);
      });
    }
    this.order = this.pieces.map((_, i) => i).sort((a, b) => this.pieces[b].size - this.pieces[a].size);
    this.heated = [];
    for (const m of mats) {
      if (m instanceof MeshStandardMaterial) this.heated.push({ mat: m, emissive: m.emissive.clone(), intensity: m.emissiveIntensity });
    }
  }

  /** Mulai pecah. `inherit` = kecepatan pesawat dalam ruang lokal pesawat. */
  start(inherit: Vector3): void {
    if (!this.exterior) return;
    this.active = true;
    this.time = 0;
    this.trailTimer = 0;
    this.rng.reset(2187);
    const rng = this.rng;
    for (const p of this.pieces) {
      p.center.copy(p.localCenter).multiply(p.obj.scale).applyQuaternion(p.quat0).add(p.pos0);
      // Terlempar menjauh dari pusat pesawat; bagian besar lebih lambat.
      _v.copy(p.center);
      if (_v.lengthSq() < 0.25) _v.set(rng.range(-1, 1), 1, rng.range(-1, 1));
      _v.normalize();
      p.vel.set(rng.range(-0.35, 0.35), rng.range(-0.2, 0.5), rng.range(-0.35, 0.35)).add(_v).normalize();
      const heavy = 1 / Math.sqrt(Math.max(1, p.size / 1.5));
      p.vel.multiplyScalar(rng.range(9, 30) * heavy).addScaledVector(inherit, 0.18);
      p.spinAxis.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      p.spinRate = rng.range(0.6, 4.2) * heavy;
      p.spin.identity();
    }
  }

  /** Posisi dunia bagian ke-`rank` (0 = terbesar), mis. untuk ledakan susulan. */
  piecePosition(rank: number, out: Vector3): Vector3 {
    const p = this.pieces[this.order[rank % Math.max(1, this.order.length)]];
    if (!p || !this.exterior) return out.set(0, 0, 0);
    return out.copy(p.center).applyMatrix4(this.exterior.matrixWorld);
  }

  update(dt: number, effects: Effects | null): void {
    if (!this.active || !this.exterior) return;
    this.time += dt;
    const drag = Math.exp(-0.12 * dt);
    for (const p of this.pieces) {
      p.vel.multiplyScalar(drag);
      p.center.addScaledVector(p.vel, dt);
      _q.setFromAxisAngle(p.spinAxis, p.spinRate * dt);
      p.spin.premultiply(_q);
      // Putar di sekitar pusat bagian: posisi = pusat − q·pusatLokal.
      p.obj.quaternion.copy(p.spin).multiply(p.quat0);
      _v.copy(p.localCenter).multiply(p.obj.scale).applyQuaternion(p.obj.quaternion);
      p.obj.position.copy(p.center).sub(_v);
    }
    // Lambung membara oranye lalu mendingin menjadi gelap.
    const heat = Math.exp(-this.time / 1.5);
    for (const h of this.heated) {
      h.mat.emissive.copy(h.emissive).lerp(HOT, MathUtils.clamp(heat * 1.6, 0, 1));
      h.mat.emissiveIntensity = h.intensity + heat * 3.2;
    }
    // Jejak percikan dari bagian terbesar selama ~2,5 detik.
    if (effects && this.time < 2.6) {
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.05;
        TRAIL.count = Math.max(1, Math.round(4 * heat + 1));
        for (let i = 0; i < Math.min(TRAIL_PIECES, this.order.length); i++) effects.burst(this.piecePosition(i, _v), TRAIL);
      }
    }
  }

  /** Pulihkan model utuh (respawn). */
  reset(): void {
    for (const p of this.pieces) {
      p.obj.position.copy(p.pos0);
      p.obj.quaternion.copy(p.quat0);
    }
    for (const h of this.heated) {
      h.mat.emissive.copy(h.emissive);
      h.mat.emissiveIntensity = h.intensity;
    }
    this.active = false;
    this.time = 0;
  }
}
