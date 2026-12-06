import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Input } from '../core/Input';
import type { CameraScript } from '../world/CameraRig';

const _m = new Matrix4();
const _v = new Vector3();
const _f = new Vector3();
const _r = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Batas kamera foto. */
const MIN_DISTANCE = 2.5;
const MAX_DISTANCE = 6000;
const PITCH_LIMIT = 1.48;
const ORBIT_SPEED = 0.0042; // radian per piksel
const ZOOM_SPEED = 0.0011; // per unit deltaY roda mouse

/**
 * Kamera bebas photo mode (P2): mengorbit titik fokus (awalnya pesawat).
 * Seret mouse = putar, roda = zoom, WASD = geser fokus di bidang datar,
 * Q/E = turun/naik, Shift = geser lebih cepat. Dunia dibekukan oleh scene;
 * kelas ini hanya menggerakkan kamera lewat `CameraRig.setScript`.
 */
export class PhotoCamera implements CameraScript {
  readonly cockpit = false;
  readonly target = new Vector3();
  yaw = 0;
  pitch = 0;
  distance = 30;
  fov = 55;
  private dragX = 0;
  private dragY = 0;
  private wheel = 0;
  private pointerId = -1;
  private lastX = 0;
  private lastY = 0;
  private attached = false;

  constructor(private readonly el: HTMLElement) {}

  /** Mulai dari pose kamera sekarang supaya tidak ada lompatan. */
  begin(camera: PerspectiveCamera, focus: Vector3): void {
    this.target.copy(focus);
    _v.copy(camera.position).sub(this.target);
    const d = _v.length();
    this.distance = MathUtils.clamp(d, MIN_DISTANCE, MAX_DISTANCE);
    if (d > 1e-4) {
      this.yaw = Math.atan2(_v.x, _v.z);
      this.pitch = MathUtils.clamp(Math.asin(MathUtils.clamp(_v.y / d, -1, 1)), -PITCH_LIMIT, PITCH_LIMIT);
    }
    this.fov = camera.fov;
    this.dragX = this.dragY = this.wheel = 0;
    this.attach();
  }

  end(): void {
    this.detach();
  }

  /** Gerakan mouse sintetis (tes otomatis). */
  inject(dx: number, dy: number, wheel = 0): void {
    this.dragX += dx;
    this.dragY += dy;
    this.wheel += wheel;
  }

  update(dt: number, input: Input): void {
    this.yaw -= this.dragX * ORBIT_SPEED;
    this.pitch = MathUtils.clamp(this.pitch + this.dragY * ORBIT_SPEED, -PITCH_LIMIT, PITCH_LIMIT);
    this.distance = MathUtils.clamp(this.distance * Math.exp(this.wheel * ZOOM_SPEED), MIN_DISTANCE, MAX_DISTANCE);
    this.dragX = this.dragY = this.wheel = 0;

    const fwd = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const side = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const lift = (input.isDown('KeyE') ? 1 : 0) - (input.isDown('KeyQ') ? 1 : 0);
    if (fwd === 0 && side === 0 && lift === 0) return;
    const fast = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 4 : 1;
    const step = Math.max(4, this.distance * 0.7) * fast * dt;
    // Arah datar dari kamera ke fokus & kanannya.
    _f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.target.addScaledVector(_f, fwd * step).addScaledVector(_r, side * step).addScaledVector(UP, lift * step);
  }

  pose(_dt: number, pos: Vector3, quat: Quaternion): number {
    const cp = Math.cos(this.pitch);
    pos.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.distance).add(this.target);
    _m.lookAt(pos, this.target, UP);
    quat.setFromRotationMatrix(_m);
    return this.fov;
  }

  private attach(): void {
    if (this.attached) return;
    this.attached = true;
    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointermove', this.onMove);
    this.el.addEventListener('pointerup', this.onUp);
    this.el.addEventListener('pointercancel', this.onUp);
    this.el.addEventListener('wheel', this.onWheel, { passive: false });
    this.el.classList.add('is-photo');
  }

  private detach(): void {
    if (!this.attached) return;
    this.attached = false;
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onUp);
    this.el.removeEventListener('wheel', this.onWheel);
    this.el.classList.remove('is-photo', 'is-dragging');
    this.pointerId = -1;
  }

  private onDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    this.pointerId = e.pointerId;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    // Tetap menerima gerakan walau kursor keluar kanvas; abaikan jika browser menolak.
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* pointer sintetis / sudah tidak aktif */
    }
    this.el.classList.add('is-dragging');
    e.preventDefault();
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    // Selisih posisi sendiri (movementX/Y tidak konsisten antarbrowser & saat zoom halaman).
    this.dragX += e.clientX - this.lastX;
    this.dragY += e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = -1;
    this.el.classList.remove('is-dragging');
    try {
      if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    } catch {
      /* abaikan */
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    // deltaMode 1 = baris (Firefox): kira-kira 33 px per baris.
    this.wheel += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
  };
}
