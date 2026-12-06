import { Vector3, type PerspectiveCamera } from 'three';
import { MISSION } from '../config/constants';
import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** Sudut kamera tetap untuk screenshot/README (`?shot=start|mid|close|top`). */
const SHOTS: Record<string, { pos: [number, number, number]; look: [number, number, number]; roll: number }> = {
  start: { pos: [0, MISSION.startHeightRs, MISSION.startDistanceRs], look: [0, 0, 0], roll: 0 },
  mid: { pos: [-4, 2.2, 30], look: [0, -0.4, 0], roll: 0.08 },
  close: { pos: [-2.5, 1.1, 11], look: [0, -0.15, 0], roll: 0.12 },
  edge: { pos: [0, 0.35, 16], look: [0, 0, 0], roll: 0 },
  top: { pos: [0, 24, 10], look: [0, 0, 0], roll: 0 },
};

const _target = new Vector3();

/**
 * Kamera mengorbit KALA dari jauh (latar menu & layar hasil). `angle` naik
 * pelan tiap frame; elevasi sedikit bergelombang.
 */
export function orbitKala(camera: PerspectiveCamera, rs: number, angle: number): void {
  const dist = 27 * rs;
  const elev = 0.085 + Math.sin(angle * 0.7) * 0.015;
  camera.position.set(Math.sin(angle) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.cos(angle) * Math.cos(elev) * dist);
  _target.set(0, -0.2 * rs, 0);
  camera.lookAt(_target);
  camera.rotateZ(-0.12);
}

/**
 * Menu utama dengan latar black hole KALA yang berputar pelan. Kamera
 * mengorbit di dekat bidang piringan; view offset menggeser KALA ke kanan
 * supaya menu di kiri tetap terbaca.
 */
export class MenuScene implements GameState<StateId> {
  readonly id = 'menu' as const;
  private angle = 0.25;
  private readonly target = new Vector3();
  private readonly shot: string | null;
  private readonly noUi: boolean;

  constructor(private readonly app: App) {
    const q = new URLSearchParams(location.search);
    this.shot = q.get('shot');
    this.noUi = q.has('noui') || !!this.shot;
  }

  enter(): void {
    this.app.resetAudioFrame();
    if (this.noUi) this.app.ui.only();
    else this.app.ui.only(this.app.ui.menu);
    this.app.refreshMenuInfo();
  }

  exit(): void {
    this.app.camera.clearViewOffset();
  }

  update(dt: number): void {
    const { camera, world } = this.app;
    const rs = world.blackHole.rs;
    const shot = this.shot ? SHOTS[this.shot] : undefined;
    if (shot) {
      camera.position.set(shot.pos[0] * rs, shot.pos[1] * rs, shot.pos[2] * rs);
      this.target.set(shot.look[0] * rs, shot.look[1] * rs, shot.look[2] * rs);
      camera.lookAt(this.target);
      camera.rotateZ(shot.roll);
    } else {
      this.angle += dt * 0.012;
      orbitKala(camera, rs, this.angle);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!this.noUi) camera.setViewOffset(w, h, w > 900 ? -w * 0.17 : 0, 0, w, h);
    }
    world.update(dt, dt);
  }
}
