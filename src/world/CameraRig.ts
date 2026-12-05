import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CAMERA, SHIP } from '../config/constants';
import type { Ship } from './ship/Ship';

export type CameraMode = 'chase' | 'cockpit' | 'cinematic';
export const CAMERA_MODES: readonly CameraMode[] = ['chase', 'cockpit', 'cinematic'];

/** Kamera yang digerakkan skrip (mis. sinematik event horizon). */
export interface CameraScript {
  /** Isi pose kamera dunia; kembalikan FOV vertikal (derajat). */
  pose(dt: number, pos: Vector3, quat: Quaternion): number;
  /** true = kamera di dalam kanopi (tampilkan interior kokpit). */
  readonly cockpit: boolean;
}

const _m = new Matrix4();
const _v = new Vector3();
const _v2 = new Vector3();
const _q = new Quaternion();

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Noise halus 1D dari jumlah sinus (untuk guncangan kamera, tanpa alokasi). */
function wobble(t: number, seed: number): number {
  return Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.17 + seed * 1.7) * 0.3 + Math.sin(t * 4.31 + seed * 2.3) * 0.2;
}

/**
 * Kamera yang mengikuti pesawat dengan halus.
 *
 * - **Chase**: orientasi kamera mengejar orientasi pesawat dengan sedikit
 *   jeda (slerp), posisi dihitung relatif terhadap pesawat sehingga tidak
 *   tertinggal walau 500 m/s. Jarak bertambah saat berakselerasi/boost.
 * - **Cockpit**: di dalam kanopi, mengikuti pesawat hampir kaku.
 * - **Cinematic**: kamera lambat di samping-belakang pesawat dengan KALA di
 *   latar, berganti sudut tiap beberapa detik.
 *
 * Ganti mode dibaurkan (blend) ~0,6 detik. Guncangan (trauma) & FOV kick saat boost.
 */
export class CameraRig {
  mode: CameraMode = 'chase';
  /** Pengali guncangan dari Pengaturan (0..1.5). */
  shakeScale = 1;
  /** Jika false, rig tidak menyentuh kamera (mis. benchmark/sinematik skrip). */
  active = true;
  /** Getaran latar 0..1 (mis. tarikan gravitasi Fase 2), di luar trauma. */
  rumble = 0;
  /** Titik yang ingin dijaga terlihat di mode sinematik (biasanya KALA). */
  readonly focus = new Vector3();

  private readonly smoothQuat = new Quaternion();
  private readonly pose = { pos: new Vector3(), quat: new Quaternion() };
  private readonly blendFrom = { offset: new Vector3(), quat: new Quaternion() };
  private blend = 1;
  private trauma = 0;
  private time = 0;
  private distLag = 0;
  private fov: number = CAMERA.fov;
  private cineTime = 0;
  private cineShot = 0;
  private readonly cinePos = new Vector3();
  private cineInit = false;
  private script: CameraScript | null = null;
  private scriptFov: number = CAMERA.fov;
  /** Dipanggil setelah kamera melompat (untuk reset motion blur). */
  onCut: (() => void) | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly ship: Ship,
  ) {}

  /** Tempel kamera langsung ke pose mode saat ini (tanpa blend), mis. setelah respawn. */
  snap(): void {
    this.smoothQuat.copy(this.ship.quaternion);
    this.blend = 1;
    this.distLag = 0;
    this.trauma = 0;
    this.cineInit = false;
    this.fov = CAMERA.fov;
    this.computePose(0);
    this.apply(0);
    this.onCut?.();
  }

  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    // Simpan pose sekarang relatif terhadap pesawat, lalu baurkan ke mode baru.
    this.blendFrom.offset.copy(this.camera.position).sub(this.ship.position);
    this.blendFrom.quat.copy(this.camera.quaternion);
    this.blend = 0;
    this.mode = mode;
    this.cineInit = false;
  }

  /**
   * Serahkan kamera ke skrip (null = kembali ke mode biasa). Dengan `blend`,
   * kamera dibaurkan dari pose sekarang seperti saat ganti mode.
   */
  setScript(script: CameraScript | null, blend = true): void {
    this.blendFrom.offset.copy(this.camera.position).sub(this.ship.position);
    this.blendFrom.quat.copy(this.camera.quaternion);
    this.script = script;
    this.blend = blend ? 0 : 1;
    this.cineInit = false;
  }

  get scripted(): boolean {
    return this.script !== null;
  }

  /** Potong langsung ke pose berikutnya (pergantian shot). */
  cut(): void {
    this.blend = 1;
    this.onCut?.();
  }

  cycle(): CameraMode {
    const i = CAMERA_MODES.indexOf(this.mode);
    this.setMode(CAMERA_MODES[(i + 1) % CAMERA_MODES.length]);
    return this.mode;
  }

  /** Tambah guncangan 0..1 (tabrakan, ledakan). */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number): void {
    if (!this.active) return;
    this.time += dt;
    this.computePose(dt);
    this.apply(dt);
    // Interior kokpit muncul saat kamera hampir sampai di kursi pilot; near
    // plane diperkecil supaya dasbor yang dekat tidak terpotong.
    const inCockpit = (this.script ? this.script.cockpit : this.mode === 'cockpit') && this.blend > 0.85;
    this.ship.setCockpitView(inCockpit);
    const near = inCockpit ? 0.12 : CAMERA.near;
    if (this.camera.near !== near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  private computePose(dt: number): void {
    const ship = this.ship;
    const pos = this.pose.pos;
    const quat = this.pose.quat;
    const follow = 1 - Math.exp(-(this.mode === 'cockpit' ? 22 : 6.5) * dt);
    this.smoothQuat.slerp(ship.quaternion, dt > 0 ? follow : 1);

    if (this.script) {
      this.scriptFov = this.script.pose(dt, pos, quat);
    } else if (this.mode === 'chase') {
      // Jarak bertambah saat berakselerasi & boost (rasa dorongan).
      const lagTarget = MathUtils.clamp(ship.acceleration * 0.03, -1.5, 4) + ship.boost * 5;
      this.distLag = dt > 0 ? MathUtils.lerp(this.distLag, lagTarget, 1 - Math.exp(-3 * dt)) : lagTarget;
      _v.set(0, CAMERA.chaseHeight, CAMERA.chaseDistance + this.distLag).applyQuaternion(this.smoothQuat);
      pos.copy(ship.position).add(_v);
      // Lihat ke titik di depan pesawat supaya pesawat duduk di sepertiga bawah layar.
      _v2.set(0, 3.0, -70).applyQuaternion(this.smoothQuat).add(ship.position);
      _v.set(0, 1, 0).applyQuaternion(this.smoothQuat);
      _m.lookAt(pos, _v2, _v);
      quat.setFromRotationMatrix(_m);
    } else if (this.mode === 'cockpit') {
      ship.anchors.cockpit.getWorldPosition(pos);
      // Ikut miring bersama badan pesawat (bank visual), seperti duduk di kokpit.
      quat.copy(this.smoothQuat).multiply(ship.visual.quaternion);
    } else {
      this.cinematicPose(dt, pos, quat);
    }
  }

  /** Sudut sinematik: pesawat di depan KALA, kamera bergeser pelan. */
  private cinematicPose(dt: number, pos: Vector3, quat: Quaternion): void {
    const ship = this.ship;
    this.cineTime += dt;
    if (this.cineTime > 9 || !this.cineInit) {
      if (this.cineInit) this.cineShot = (this.cineShot + 1) % 3;
      this.cineTime = 0;
    }
    // Arah dari KALA ke pesawat: kamera di "belakang" pesawat relatif KALA.
    _v.copy(ship.position).sub(this.focus);
    const dist = _v.length();
    const away = _v.divideScalar(Math.max(dist, 1e-3));
    // Basis kecil: sumbu samping horizontal.
    _v2.crossVectors(away, ship.up).normalize();
    if (_v2.lengthSq() < 1e-6) _v2.set(1, 0, 0);
    const t = this.cineTime;
    let back = 46;
    let side = 18;
    let height = 7;
    if (this.cineShot === 0) {
      side = 16 + t * 1.2;
      height = 4 + t * 0.35;
    } else if (this.cineShot === 1) {
      back = 30 - t * 0.6;
      side = -22 + t * 0.9;
      height = -3.5;
    } else {
      back = 70 - t * 1.6;
      side = 6;
      height = 16 - t * 0.6;
    }
    // Posisi ideal relatif terhadap pesawat, dengan sedikit sapuan horizontal.
    const target = _v.copy(away).multiplyScalar(back).addScaledVector(_v2, side).addScaledVector(ship.up, height).add(ship.position);
    if (!this.cineInit) {
      this.cinePos.copy(target).sub(ship.position);
      this.cineInit = true;
    }
    // Haluskan offset (relatif pesawat) supaya pergantian shot tidak patah.
    _v2.copy(target).sub(ship.position);
    this.cinePos.lerp(_v2, 1 - Math.exp(-1.4 * dt));
    pos.copy(ship.position).add(this.cinePos);
    // Lihat sedikit ke depan pesawat ke arah KALA.
    _v2.copy(this.focus).sub(ship.position).normalize().multiplyScalar(26).add(ship.position);
    _m.lookAt(pos, _v2, ship.up);
    quat.setFromRotationMatrix(_m);
  }

  private apply(dt: number): void {
    const cam = this.camera;
    const ship = this.ship;
    const { pos, quat } = this.pose;

    if (this.blend < 1 && dt > 0) {
      this.blend = Math.min(1, this.blend + dt / 0.6);
      const e = ease(this.blend);
      _v.copy(this.blendFrom.offset).add(ship.position);
      cam.position.copy(_v).lerp(pos, e);
      cam.quaternion.copy(this.blendFrom.quat).slerp(quat, e);
    } else {
      cam.position.copy(pos);
      cam.quaternion.copy(quat);
    }

    // ── Guncangan (trauma²) + getaran halus saat boost ─────────────────
    this.trauma = Math.max(0, this.trauma - dt * 0.9);
    const boostRumble = ship.boost * 0.22;
    const rumble = this.rumble * 0.3;
    const shake = (this.trauma * this.trauma + boostRumble * boostRumble + rumble * rumble) * this.shakeScale;
    if (shake > 1e-4) {
      const t = this.time * 18;
      const s = this.mode === 'cockpit' && !this.script ? 0.5 : 1;
      _v.set(wobble(t, 1.3), wobble(t, 7.9), 0).multiplyScalar(0.55 * shake * s).applyQuaternion(cam.quaternion);
      cam.position.add(_v);
      _q.setFromAxisAngle(_v.set(wobble(t, 3.1), wobble(t, 5.4), wobble(t, 9.2) * 0.6).normalize(), 0.03 * shake * s);
      cam.quaternion.multiply(_q);
    }

    // ── FOV: kick saat boost, sedikit melebar di kecepatan tinggi ──────
    const speedT = MathUtils.clamp((ship.speed - SHIP.cruiseSpeed) / (SHIP.maxSpeed - SHIP.cruiseSpeed), 0, 1);
    const targetFov = this.script ? this.scriptFov : CAMERA.fov + ship.boost * CAMERA.boostFovKick + speedT * 3 + (this.mode === 'cockpit' ? 6 : 0);
    this.fov = dt > 0 && !this.script ? MathUtils.lerp(this.fov, targetFov, 1 - Math.exp(-4 * dt)) : targetFov;
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }
}
