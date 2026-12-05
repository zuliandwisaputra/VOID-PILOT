import { Vector3 } from 'three';
import { CAMERA, MISSION, SHIP } from '../config/constants';
import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';
import type { FlightHudData } from '../ui/HudScreen';

const _p = new Vector3();
const _s = new Vector3();

/**
 * Misi utama. Sesi 3: penerbangan bebas dari posisi awal misi (70 Rs dari
 * KALA) dengan semua kontrol, kamera follow, HUD terbang, dan layar Jeda.
 * Sesi 4 menambah asteroid, hull/energi, gravitasi, dan fase misi.
 */
export class GameScene implements GameState<StateId> {
  readonly id = 'game' as const;
  private paused = false;
  /** Waktu (detik) sejak terakhir jeda/lanjut — mencegah Esc ganda saat lepas pointer lock. */
  private sinceToggle = 10;
  private readonly aim = { x: 0, y: 0 };
  private readonly vel = { x: 0, y: 0 };
  private readonly hud: FlightHudData = {
    speed: 0,
    speedT: 0,
    targetT: 0,
    boosting: false,
    aim: null,
    velocity: null,
    stickX: 0,
    stickY: 0,
  };

  constructor(private readonly app: App) {}

  enter(): void {
    const { ui, world, input } = this.app;
    ui.only(ui.hud);
    world.setGameplay(true);
    this.spawn();
    ui.hud.setCameraMode(world.rig.mode, false);
    ui.hud.showControlsHint();
    ui.hud.onClickToFly = () => void input.requestPointerLock();
    ui.pause.handlers = {
      resume: () => this.resume(),
      restart: () => {
        this.spawn();
        this.resume();
      },
      settings: () => this.openSettings(),
      menu: () => this.app.states.go('menu'),
    };
    input.onPointerLockChange = (locked) => {
      ui.hud.setClickToFly(!locked && !this.paused);
      // Esc saat mouse terkunci: browser melepas kunci → jeda otomatis.
      if (!locked && !this.paused && this.app.states.is('game')) this.pause();
    };
    this.app.renderer.canvas.addEventListener('click', this.onCanvasClick);
    document.body.classList.add('is-flying');
    this.paused = false;
    this.sinceToggle = 10;
    ui.hud.setClickToFly(!input.pointerLocked);
    void input.requestPointerLock();
  }

  exit(): void {
    const { ui, world, input, camera } = this.app;
    world.setGameplay(false);
    input.onPointerLockChange = null;
    input.exitPointerLock();
    ui.pause.handlers = null;
    ui.hud.onClickToFly = null;
    this.app.renderer.canvas.removeEventListener('click', this.onCanvasClick);
    document.body.classList.remove('is-flying');
    this.paused = false;
    camera.fov = CAMERA.fov;
    camera.near = CAMERA.near;
    camera.updateProjectionMatrix();
  }

  /** Pesawat di posisi awal misi: 70 Rs dari KALA, sedikit di atas bidang piringan. */
  private spawn(): void {
    const { world } = this.app;
    const rs = world.blackHole.rs;
    _p.set(0, MISSION.startHeightRs * rs, MISSION.startDistanceRs * rs);
    world.ship.spawn(_p, world.blackHole.position);
    world.rig.snap();
    world.trail.clear();
    world.envProbe.invalidate();
  }

  private readonly onCanvasClick = (): void => {
    if (!this.paused && !this.app.input.pointerLocked) void this.app.input.requestPointerLock();
  };

  private pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.sinceToggle = 0;
    const { ui, input } = this.app;
    ui.hud.setClickToFly(false);
    ui.pause.show();
    input.exitPointerLock();
  }

  private resume(): void {
    const { ui, input } = this.app;
    this.paused = false;
    this.sinceToggle = 0;
    ui.pause.hide();
    ui.settingsScreen.hide();
    ui.hud.setClickToFly(!input.pointerLocked);
    void input.requestPointerLock();
  }

  private openSettings(): void {
    const { ui } = this.app;
    ui.pause.hide();
    ui.settingsScreen.open(() => {
      ui.settingsScreen.hide();
      ui.pause.show();
    });
  }

  update(dt: number): void {
    const { input, world, ui, settings } = this.app;
    const c = input.state;
    this.sinceToggle += dt;

    if (this.paused) {
      if (c.pausePressed && this.sinceToggle > 0.35) {
        if (ui.settingsScreen.visible) {
          ui.settingsScreen.hide();
          ui.pause.show();
        } else {
          this.resume();
        }
      }
      // Dunia membeku saat jeda (waktu dunia = 0), tetapi tetap dirender.
      world.update(dt, 0);
      return;
    }
    if (c.pausePressed && this.sinceToggle > 0.35) {
      this.pause();
      world.update(dt, 0);
      return;
    }

    if (c.cameraPressed) ui.hud.setCameraMode(world.rig.cycle());

    const ship = world.ship;
    ship.update(dt, c, {
      sensitivity: settings.get('mouseSensitivity'),
      invertY: settings.get('invertY'),
      controlScale: 1,
    });
    world.rig.shakeScale = settings.get('cameraShake');
    world.rig.update(dt);
    world.update(dt, dt * this.app.timeScale);
    this.updateHud(dt);
  }

  private updateHud(dt: number): void {
    const { world, camera, ui } = this.app;
    const ship = world.ship;
    const h = this.hud;
    const top = SHIP.maxSpeed * SHIP.boostMultiplier;
    h.speed = ship.speed;
    h.speedT = Math.min(1, Math.max(0, (ship.speed - SHIP.minSpeed) / (top - SHIP.minSpeed)));
    h.targetT = Math.min(1, Math.max(0, (ship.targetSpeed - SHIP.minSpeed) / (top - SHIP.minSpeed)));
    h.boosting = ship.boosting;
    h.aim = project(ship.aimPoint(800, _s), camera, this.aim);
    h.velocity = ship.speed > 5 ? project(ship.velocityPoint(800, _s), camera, this.vel) : null;
    h.stickX = ship.stick.x;
    h.stickY = ship.stick.y;
    ui.hud.update(dt, h);
  }
}

/** Proyeksikan titik dunia ke piksel layar; null jika di belakang kamera. */
function project(p: Vector3, camera: App['camera'], out: { x: number; y: number }): { x: number; y: number } | null {
  _p.copy(p).project(camera);
  if (_p.z > 1 || _p.z < -1) return null;
  out.x = (_p.x * 0.5 + 0.5) * window.innerWidth;
  out.y = (-_p.y * 0.5 + 0.5) * window.innerHeight;
  return out;
}
