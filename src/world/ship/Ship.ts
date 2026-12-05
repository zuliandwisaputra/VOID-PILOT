import { Group, MathUtils, Matrix4, Object3D, PointLight, Quaternion, Vector2, Vector3, Color } from 'three';
import { PALETTE, SHIP } from '../../config/constants';
import type { ControlState } from '../../core/Input';
import { EngineFlame } from './EngineFlame';
import { NavLights } from './NavLights';
import { loadShipModel } from './ShipGltf';
import { ShipWreck } from './ShipWreck';
import { buildPlaceholderShip, SHIP_ANCHORS, type ShipAnchor, type ShipModelParts } from './ShipModel';

export interface FlightOptions {
  /** Pengali sensitivitas mouse dari Pengaturan. */
  sensitivity: number;
  invertY: boolean;
  /** 0..1 — kendali berkurang (dekat horizon). */
  controlScale: number;
}

const _m = new Matrix4();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _v = new Vector3();
const _v2 = new Vector3();
const UP = new Vector3(0, 1, 0);

/** exp-smoothing yang tidak bergantung frame rate. */
function damp(current: number, target: number, rate: number, dt: number): number {
  return MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt));
}

/**
 * Pesawat pemain: model penerbangan arcade-sim + visual (model, api mesin,
 * lampu navigasi).
 *
 * Model penerbangan:
 * - Mouse menggerakkan "stik virtual" yang kembali ke tengah dengan halus;
 *   defleksi stik → laju pitch/yaw target. Total belokan per piksel ≈
 *   SHIP.mouseSensitivity radian, jadi terasa seperti membidik langsung tapi
 *   dengan inersia pesawat.
 * - Kecepatan sudut mengejar target dengan redaman (inersia rotasi).
 * - W/S mengubah kecepatan target (tetap saat dilepas), Shift = boost
 *   (memakai energi). Vektor kecepatan mengikuti hidung dengan "grip",
 *   sehingga belokan tajam sedikit melayang (drift).
 * - Visual miring (bank) saat berbelok, terpisah dari fisika.
 */
export class Ship {
  /** Transform fisik (posisi & orientasi dunia). */
  readonly root = new Group();
  /** Anak root: kemiringan visual saat berbelok. */
  readonly visual = new Group();
  model: ShipModelParts;
  readonly anchors: Record<ShipAnchor, Object3D>;
  readonly flames: EngineFlame[] = [];
  readonly nav: NavLights;
  /** Lampu titik kecil dari api mesin (menerangi ekor & sirip). */
  readonly engineLight: PointLight;
  /** Pesawat yang hancur berkeping (ledakan). */
  readonly wreck = new ShipWreck();

  readonly velocity = new Vector3();
  /** Kecepatan sudut lokal (rad/s): x = pitch, y = yaw, z = roll. */
  readonly angularVelocity = new Vector3();
  /** Stik virtual dari mouse, -1..1. */
  readonly stick = new Vector2();
  readonly forward = new Vector3(0, 0, -1);
  readonly up = new Vector3(0, 1, 0);
  readonly right = new Vector3(1, 0, 0);
  /** Percepatan eksternal (gravitasi, dorongan tabrakan) yang ditambahkan tiap frame. */
  readonly externalAccel = new Vector3();

  /** Tambahan kecepatan dari tarikan gravitasi saat menukik ke KALA (m/s). */
  assist = 0;
  /** false setelah meledak: tidak dirender & tidak dikendalikan. */
  alive = true;
  speed: number = SHIP.cruiseSpeed;
  targetSpeed: number = SHIP.cruiseSpeed;
  /** 0..1 dihaluskan: seberapa aktif boost. */
  boost = 0;
  boosting = false;
  /** 0..1 */
  energy = 1;
  /** 0..1 */
  hull = 1;
  /** Daya dorong 0..1 untuk efek (api, audio). */
  thrust = 0.5;
  /** Percepatan maju saat ini (m/s²), untuk kamera. */
  acceleration = 0;
  private bank = 0;
  private pitchTilt = 0;
  private time = 0;
  /** Waktu animasi efek (api, lampu) — bisa melambat oleh dilatasi waktu. */
  private fxTime = 0;
  /** Jika false, pesawat tidak menerima input (mis. sinematik). */
  controllable = true;

  constructor() {
    this.root.name = 'player-ship';
    this.root.add(this.visual);
    this.model = buildPlaceholderShip();
    this.visual.add(this.model.root);
    this.anchors = this.model.anchors;
    this.flames.push(new EngineFlame(this.anchors.engineL, this.model.nozzleRadius, 1.3), new EngineFlame(this.anchors.engineR, this.model.nozzleRadius, 4.7));
    this.nav = new NavLights(this.anchors);
    this.engineLight = new PointLight(new Color(PALETTE.engine), 0, 20, 2);
    this.engineLight.position.set(0, -0.2, 11.5);
    this.visual.add(this.engineLight);
    this.wreck.prepare(this.model.exterior);
  }

  get position(): Vector3 {
    return this.root.position;
  }

  get quaternion(): Quaternion {
    return this.root.quaternion;
  }

  /** Taruh pesawat di `position` menghadap `lookAt`, kecepatan jelajah. */
  spawn(position: Vector3, lookAt: Vector3): void {
    this.root.position.copy(position);
    _m.lookAt(position, lookAt, UP);
    this.root.quaternion.setFromRotationMatrix(_m);
    this.speed = this.targetSpeed = SHIP.cruiseSpeed;
    this.updateBasis();
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.angularVelocity.set(0, 0, 0);
    this.stick.set(0, 0);
    this.externalAccel.set(0, 0, 0);
    this.boost = 0;
    this.boosting = false;
    this.energy = 1;
    this.hull = 1;
    this.bank = this.pitchTilt = 0;
    this.visual.rotation.set(0, 0, 0);
    this.controllable = true;
    this.alive = true;
    this.assist = 0;
    this.thrust = 0.5;
    if (this.wreck.active) this.wreck.reset();
    this.setEffectsVisible(true);
    this.root.visible = true;
    this.root.updateMatrixWorld(true);
  }

  /** Api mesin, lampu navigasi & lampu mesin. */
  private setEffectsVisible(on: boolean): void {
    for (const f of this.flames) f.setVisible(on);
    this.nav.setVisible(on);
    this.engineLight.visible = on;
  }

  /**
   * Hull habis: pesawat pecah berkeping. Bagian-bagian model terlempar
   * (lihat ShipWreck), api mesin & lampu padam.
   */
  breakApart(): void {
    this.alive = false;
    this.controllable = false;
    this.setEffectsVisible(false);
    this.setCockpitView(false);
    // Kecepatan pesawat → ruang lokal pesawat (bagian mewarisi sebagian).
    _v.copy(this.velocity).applyQuaternion(_q.copy(this.root.quaternion).invert());
    this.wreck.start(_v);
  }

  /**
   * Belokkan hidung ke arah `dir` (ternormalisasi) paling banyak `rate` rad/s —
   * tarikan KALA saat kendali hilang di Fase 3.
   */
  steerToward(dir: Vector3, rate: number, dt: number): void {
    const angle = this.forward.angleTo(dir);
    if (angle < 1e-5 || rate <= 0) return;
    _q.setFromUnitVectors(this.forward, dir);
    _q2.identity().slerp(_q, Math.min(1, (rate * dt) / angle));
    this.root.quaternion.premultiply(_q2).normalize();
    this.updateBasis();
  }

  /** Pose dari skrip (sinematik): posisi, arah hidung, arah atas, kecepatan. */
  setPose(position: Vector3, forward: Vector3, up: Vector3, velocity: Vector3): void {
    this.root.position.copy(position);
    _v.copy(position).add(forward);
    _m.lookAt(position, _v, up);
    this.root.quaternion.setFromRotationMatrix(_m);
    this.velocity.copy(velocity);
    this.speed = velocity.length();
    this.updateBasis();
  }

  private updateBasis(): void {
    const q = this.root.quaternion;
    this.forward.set(0, 0, -1).applyQuaternion(q);
    this.up.set(0, 1, 0).applyQuaternion(q);
    this.right.set(1, 0, 0).applyQuaternion(q);
  }

  update(dt: number, c: ControlState, opts: FlightOptions): void {
    this.time += dt;
    const ctrl = this.controllable ? opts.controlScale : 0;

    // ── Stik virtual dari mouse ─────────────────────────────────────────
    // Total belokan per piksel ≈ SHIP.mouseSensitivity (lihat komentar kelas).
    const recenter = 3.2;
    const k = (SHIP.mouseSensitivity * recenter * opts.sensitivity) / SHIP.maxPitchRate;
    const invert = opts.invertY ? -1 : 1;
    this.stick.x += c.mouseX * k;
    this.stick.y += -c.mouseY * k * invert;
    const len = this.stick.length();
    if (len > 1) this.stick.divideScalar(len);
    this.stick.multiplyScalar(Math.exp(-recenter * dt));

    // Gamepad: stik kiri langsung (tanpa recenter, stik fisik sudah kembali sendiri).
    const padPitch = -c.stickPitch * invert;
    const padYaw = c.stickYaw;

    const pitchIn = MathUtils.clamp(this.stick.y + padPitch, -1, 1);
    const yawIn = MathUtils.clamp(this.stick.x + padYaw, -1, 1);
    const targetPitch = pitchIn * SHIP.maxPitchRate * ctrl;
    const targetYaw = -yawIn * SHIP.maxYawRate * ctrl;
    const targetRoll = c.roll * SHIP.maxRollRate * ctrl;
    const ang = this.angularVelocity;
    const a = 1 - Math.exp(-SHIP.angularDamping * dt);
    ang.x += (targetPitch - ang.x) * a;
    ang.y += (targetYaw - ang.y) * a;
    ang.z += (targetRoll - ang.z) * (1 - Math.exp(-SHIP.angularDamping * 0.8 * dt));

    // Integrasi orientasi di ruang lokal.
    _v.copy(ang).multiplyScalar(dt);
    const angle = _v.length();
    if (angle > 1e-7) {
      _q.setFromAxisAngle(_v.divideScalar(angle), angle);
      this.root.quaternion.multiply(_q).normalize();
    }
    this.updateBasis();

    // ── Kecepatan ───────────────────────────────────────────────────────
    const throttle = c.throttle * ctrl;
    this.targetSpeed = MathUtils.clamp(this.targetSpeed + throttle * SHIP.throttleRate * dt, SHIP.minSpeed, SHIP.maxSpeed);
    const wantBoost = c.boost && ctrl > 0 && this.energy > 0.005;
    this.boosting = wantBoost;
    if (wantBoost) this.energy = Math.max(0, this.energy - SHIP.boostDrain * dt);
    else this.energy = Math.min(1, this.energy + SHIP.energyRegen * dt);
    this.boost = damp(this.boost, wantBoost ? 1 : 0, wantBoost ? 5 : 2.6, dt);
    const goal = this.targetSpeed * (1 + (SHIP.boostMultiplier - 1) * this.boost) + this.assist;
    const prevSpeed = this.speed;
    this.speed = damp(this.speed, goal, SHIP.speedResponse * (wantBoost ? 1.6 : 1), dt);
    this.acceleration = dt > 0 ? (this.speed - prevSpeed) / dt : 0;

    // Kecepatan mengikuti hidung dengan grip (drift saat belok tajam).
    _v.copy(this.forward).multiplyScalar(this.speed);
    this.velocity.lerp(_v, 1 - Math.exp(-SHIP.grip * dt));
    this.velocity.addScaledVector(this.externalAccel, dt);
    this.root.position.addScaledVector(this.velocity, dt);

    // Daya dorong untuk efek: tinggi saat mempercepat, rendah saat mengerem.
    const cruiseT = (this.targetSpeed - SHIP.minSpeed) / (SHIP.maxSpeed - SHIP.minSpeed);
    const accelT = MathUtils.clamp(this.acceleration / 80, -0.4, 0.6);
    this.thrust = damp(this.thrust, MathUtils.clamp(0.25 + cruiseT * 0.6 + accelT + (throttle > 0 ? 0.15 : 0), 0.08, 1), 6, dt);

    // ── Visual: bank & angguk ───────────────────────────────────────────
    this.bank = damp(this.bank, ang.y * 0.42 - ang.z * 0.06, 4.5, dt);
    this.pitchTilt = damp(this.pitchTilt, -ang.x * 0.05, 4, dt);
    this.visual.rotation.set(this.pitchTilt, 0, this.bank);
    this.visual.position.y = Math.sin(this.time * 1.1) * 0.05;

    this.updateEffects(dt);
  }

  /**
   * Update api mesin & lampu (dipanggil juga saat pesawat dikendalikan skrip).
   * `dt` boleh sudah termasuk dilatasi waktu → animasi melambat/membeku.
   */
  updateEffects(dt: number): void {
    this.fxTime += dt;
    for (const f of this.flames) f.update(this.fxTime, this.thrust, this.boost);
    this.nav.update(this.fxTime);
    const p = 0.35 + this.thrust * 0.65 + this.boost;
    this.model.engineCore.color.set(PALETTE.engine).multiplyScalar(1.6 + p * 2.8);
    this.engineLight.intensity = 10 + p * 26;
  }

  /** Arah hidung di dunia + jarak → titik bidik (untuk crosshair). */
  aimPoint(distance: number, out: Vector3): Vector3 {
    return out.copy(this.forward).multiplyScalar(distance).add(this.root.position);
  }

  /** Titik ke arah vektor kecepatan (untuk penanda velocity vector). */
  velocityPoint(distance: number, out: Vector3): Vector3 {
    _v2.copy(this.velocity);
    if (_v2.lengthSq() < 1e-6) _v2.copy(this.forward);
    return out.copy(_v2.normalize()).multiplyScalar(distance).add(this.root.position);
  }

  setVisible(v: boolean): void {
    this.root.visible = v;
  }

  /** Kamera kokpit: tampilkan interior. */
  setCockpitView(on: boolean): void {
    this.model.cockpitInterior.visible = on;
    this.model.exterior.visible = !on;
  }

  /**
   * Muat model Blender (GLB + Draco) dan ganti placeholder. Jika gagal
   * (mis. file tidak ada), placeholder tetap dipakai.
   */
  async loadModel(): Promise<boolean> {
    try {
      this.setModel(await loadShipModel());
      return true;
    } catch (err) {
      console.warn('[VOID PILOT] Model pesawat GLB gagal dimuat, memakai placeholder.', err);
      return false;
    }
  }

  /** Ganti model visual; efek yang menempel di anchor ikut dipindah. */
  setModel(parts: ShipModelParts): void {
    const old = this.model;
    const cockpitView = old.cockpitInterior.visible;
    this.visual.remove(old.root);
    this.visual.add(parts.root);
    for (const name of SHIP_ANCHORS) {
      const from = old.anchors[name];
      const to = parts.anchors[name];
      while (from.children.length > 0) to.add(from.children[0]);
      this.anchors[name] = to;
    }
    for (const f of this.flames) f.setRadius(parts.nozzleRadius);
    if (this.wreck.active) this.wreck.reset();
    this.model = parts;
    this.wreck.prepare(parts.exterior);
    this.setCockpitView(cockpitView);
    old.dispose();
  }

  dispose(): void {
    this.model.dispose();
    for (const f of this.flames) f.dispose();
    this.nav.dispose();
  }
}
