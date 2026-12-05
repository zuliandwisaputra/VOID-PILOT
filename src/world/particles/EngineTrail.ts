import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { PALETTE } from '../../config/constants';
import { Random } from '../../core/Random';
import trailFrag from '../../shaders/trail.frag';
import trailVert from '../../shaders/trail.vert';
import type { Ship } from '../ship/Ship';

const _a = new Vector3();
const _b = new Vector3();
const _vel = new Vector3();

/**
 * Jejak partikel ion dari kedua mesin. Ring buffer di GPU: CPU hanya menulis
 * partikel yang baru lahir (posisi, kecepatan, waktu lahir) dan shader
 * menghitung posisi saat ini. Jumlah partikel mengikuti preset.
 */
export class EngineTrail {
  readonly points: Points;
  private readonly material: ShaderMaterial;
  private geometry: BufferGeometry | null = null;
  private spawnAttr!: BufferAttribute;
  private velAttr!: BufferAttribute;
  private capacity = 0;
  private head = 0;
  private time = 0;
  private carry = 0;
  private readonly rng = new Random(7);
  private readonly prevNozzle = [new Vector3(), new Vector3()];
  private hasPrev = false;
  private nozzles: Object3D[] = [];

  constructor() {
    this.material = new ShaderMaterial({
      vertexShader: trailVert,
      fragmentShader: trailFrag,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelScale: { value: 600 },
        uMaxSize: { value: 48 },
        uColorHot: { value: new Color(PALETTE.engine).lerp(new Color(1, 1, 1), 0.2).multiplyScalar(1.2) },
        uColorCool: { value: new Color(PALETTE.nebulaBlue).lerp(new Color(PALETTE.nebulaPurple), 0.5).multiplyScalar(0.35) },
        uIntensity: { value: 1 },
      },
    });
    this.points = new Points(new BufferGeometry(), this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
  }

  setCapacity(count: number): void {
    if (count === this.capacity) return;
    this.geometry?.dispose();
    this.capacity = Math.max(64, count);
    const g = new BufferGeometry();
    // Posisi dummy (wajib untuk three.js); posisi asli dihitung dari aSpawn.
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.capacity * 3), 3));
    this.spawnAttr = new BufferAttribute(new Float32Array(this.capacity * 4).fill(-1e6), 4).setUsage(DynamicDrawUsage);
    this.velAttr = new BufferAttribute(new Float32Array(this.capacity * 4), 4).setUsage(DynamicDrawUsage);
    const seed = new Float32Array(this.capacity);
    for (let i = 0; i < this.capacity; i++) seed[i] = this.rng.next();
    g.setAttribute('aSpawn', this.spawnAttr);
    g.setAttribute('aVel', this.velAttr);
    g.setAttribute('aSeed', new BufferAttribute(seed, 1));
    this.geometry = g;
    this.points.geometry = g;
    this.head = 0;
    this.hasPrev = false;
  }

  /** Hapus semua partikel (respawn). */
  clear(): void {
    if (!this.geometry) return;
    (this.spawnAttr.array as Float32Array).fill(-1e6);
    this.spawnAttr.clearUpdateRanges();
    this.spawnAttr.needsUpdate = true;
    this.hasPrev = false;
  }

  setPixelScale(scale: number): void {
    this.material.uniforms.uPixelScale.value = scale;
    // Kepadatan partikel berbeda per preset: jaga kecerahan total tetap mirip.
    this.material.uniforms.uIntensity.value = Math.min(1.6, Math.sqrt(1600 / Math.max(this.capacity, 1)));
  }

  /**
   * @param worldDt waktu dunia (ikut dilatasi waktu)
   */
  update(worldDt: number, ship: Ship): void {
    if (!this.geometry) return;
    this.time += worldDt;
    this.material.uniforms.uTime.value = this.time;
    // Pesawat hancur: partikel yang ada tetap memudar, tidak ada emisi baru.
    if (!ship.alive) {
      this.hasPrev = false;
      return;
    }
    const nozzles = this.nozzles;
    if (nozzles.length === 0 || nozzles[0] !== ship.anchors.engineL) {
      nozzles.length = 0;
      nozzles.push(ship.anchors.engineL, ship.anchors.engineR);
      this.hasPrev = false;
    }
    if (!this.hasPrev) {
      for (let i = 0; i < 2; i++) nozzles[i].getWorldPosition(this.prevNozzle[i]);
      this.hasPrev = true;
    }
    const life = 0.6 + ship.boost * 0.4;
    // Laju emisi: kapasitas habis dalam satu umur partikel pada daya penuh.
    const rate = (this.capacity / life) * (0.35 + ship.thrust * 0.45 + ship.boost * 0.2);
    this.carry += rate * worldDt;
    const count = Math.min(Math.floor(this.carry), this.capacity >> 1);
    this.carry -= count;
    if (worldDt <= 0) return;

    const spawn = this.spawnAttr.array as Float32Array;
    const vel = this.velAttr.array as Float32Array;
    const start = this.head;
    const exhaust = 26 + ship.thrust * 30 + ship.boost * 45;
    for (let n = 0; n < count; n++) {
      const e = n & 1;
      const nozzle = nozzles[e];
      nozzle.getWorldPosition(_b);
      // Interpolasi di sepanjang lintasan frame ini → jejak rapat tanpa celah.
      const f = (n + this.rng.next()) / Math.max(count, 1);
      _a.copy(this.prevNozzle[e]).lerp(_b, f);
      const r = Math.sqrt(this.rng.next()) * 0.42;
      const th = this.rng.next() * Math.PI * 2;
      _a.addScaledVector(ship.right, Math.cos(th) * r).addScaledVector(ship.up, Math.sin(th) * r);
      // Kecepatan dunia: mewarisi sebagian kecepatan pesawat, keluar ke belakang.
      _vel.copy(ship.velocity).multiplyScalar(0.94).addScaledVector(ship.forward, -exhaust);
      _vel.x += (this.rng.next() - 0.5) * 2.5;
      _vel.y += (this.rng.next() - 0.5) * 2.5;
      _vel.z += (this.rng.next() - 0.5) * 2.5;
      const i = this.head;
      spawn[i * 4] = _a.x;
      spawn[i * 4 + 1] = _a.y;
      spawn[i * 4 + 2] = _a.z;
      // Waktu lahir disebar dalam frame supaya partikel tidak menggumpal.
      spawn[i * 4 + 3] = this.time - worldDt * (1 - f);
      vel[i * 4] = _vel.x;
      vel[i * 4 + 1] = _vel.y;
      vel[i * 4 + 2] = _vel.z;
      vel[i * 4 + 3] = life * (0.55 + this.rng.next() * 0.45);
      this.head = (this.head + 1) % this.capacity;
    }
    for (let i = 0; i < 2; i++) nozzles[i].getWorldPosition(this.prevNozzle[i]);
    if (count > 0) this.markDirty(start, count);
  }

  private markDirty(start: number, count: number): void {
    for (let k = 0; k < 2; k++) {
      const attr = k === 0 ? this.spawnAttr : this.velAttr;
      attr.clearUpdateRanges();
      if (start + count <= this.capacity) {
        attr.addUpdateRange(start * 4, count * 4);
      } else {
        const first = this.capacity - start;
        attr.addUpdateRange(start * 4, first * 4);
        attr.addUpdateRange(0, (count - first) * 4);
      }
      attr.needsUpdate = true;
    }
  }

  setVisible(v: boolean): void {
    this.points.visible = v;
  }

  dispose(): void {
    this.geometry?.dispose();
    this.material.dispose();
  }
}
