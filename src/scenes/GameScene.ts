import { Vector3, type PerspectiveCamera } from 'three';
import { CAMERA, CELLS, MISSION, SHIP } from '../config/constants';
import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';
import { Mission } from '../gameplay/Mission';
import type { FlightHudData, MissionHudData, ScreenMarker } from '../ui/HudScreen';
import { fmt, t } from '../ui/i18n';

const _p = new Vector3();
const _s = new Vector3();
const _c = new Vector3();

/** Kecepatan autopilot saat briefing (m/s). */
const BRIEFING_SPEED = 45;

/**
 * Misi utama: briefing → Fase 1 (sabuk asteroid) → Fase 2 (medan gravitasi)
 * → Fase 3 (event horizon, sinematik penuh di Sesi 6). Hull 0% → ledakan →
 * layar "Misi Gagal" (Ulangi kembali ke briefing, atau Menu).
 */
export class GameScene implements GameState<StateId> {
  readonly id = 'game' as const;
  readonly mission: Mission;
  private paused = false;
  /** Waktu (detik) sejak terakhir jeda/lanjut — mencegah Esc ganda saat lepas pointer lock. */
  private sinceToggle = 10;
  private failedShown = false;
  private horizonTimer = 0;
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
  private readonly missionHud: MissionHudData = {
    phase: 1,
    hull: 1,
    energy: 1,
    dataTB: 0,
    cells: 0,
    cellsTotal: CELLS.count,
    distanceRs: MISSION.startDistanceRs,
    missionTime: 0,
    dilation: 1,
    fps: 0,
    showFps: true,
    warnHull: false,
    warnEnergy: false,
    warnGravity: false,
    warnProximity: false,
    warnCourse: false,
    warnControl: false,
    kala: { x: 0, y: 0, onScreen: false, angle: 0, visible: false },
    cell: { x: 0, y: 0, onScreen: false, angle: 0, visible: false },
    cellDistance: 0,
  };
  private gravityWarnTimer = 0;

  constructor(private readonly app: App) {
    this.mission = new Mission(app.world);
    this.mission.on('phase', (p) => {
      this.app.ui.hud.showPhaseBanner(p);
      if (p === 2) this.gravityWarnTimer = 6;
    });
    this.mission.on('hit', ({ damage }) => {
      this.app.ui.hud.flashHit(0.35 + damage * 1.8);
      this.app.ui.hud.showToast(`${t('hud.hit')} · −${Math.round(damage * 100)}% ${t('hud.hull')}`, 1.4);
    });
    this.mission.on('cell', ({ value }) => {
      this.app.ui.hud.showToast(`${t('hud.cellPickup')} · +${fmt(value)} TB · ${t('hud.energyGain')} +${Math.round(CELLS.energy * 100)}%`, 2.2);
    });
    this.mission.on('death', () => this.app.ui.hud.flashHit(1.4));
    this.mission.on('horizon', () => {
      this.horizonTimer = 3;
      this.app.ui.hud.showToast(t('hud.horizonReached'), 3);
    });
  }

  enter(): void {
    const { ui, world, input } = this.app;
    world.setGameplay(true);
    ui.fps.setSuppressed(true);
    ui.hud.setCameraMode(world.rig.mode, false);
    ui.hud.onClickToFly = () => void input.requestPointerLock();
    ui.briefing.onSkip = () => this.startFlight();
    ui.failed.handlers = {
      retry: () => this.beginRun(true),
      menu: () => this.app.states.go('menu'),
    };
    ui.pause.handlers = {
      resume: () => this.resume(),
      restart: () => {
        this.resume();
        this.beginRun(false);
      },
      settings: () => this.openSettings(),
      menu: () => this.app.states.go('menu'),
    };
    input.onPointerLockChange = (locked) => {
      const flying = this.mission.stage === 'flight';
      ui.hud.setClickToFly(!locked && !this.paused && flying);
      // Esc saat mouse terkunci: browser melepas kunci → jeda otomatis.
      if (!locked && !this.paused && flying && this.app.states.is('game')) this.pause();
    };
    this.app.renderer.canvas.addEventListener('click', this.onCanvasClick);
    document.body.classList.add('is-flying');
    this.paused = false;
    this.sinceToggle = 10;
    this.beginRun(true);
  }

  exit(): void {
    const { ui, world, input, camera } = this.app;
    world.setGameplay(false);
    world.rig.rumble = 0;
    input.onPointerLockChange = null;
    input.exitPointerLock();
    ui.pause.handlers = null;
    ui.failed.handlers = null;
    ui.briefing.onSkip = null;
    ui.hud.onClickToFly = null;
    ui.fps.setSuppressed(false);
    this.app.renderer.canvas.removeEventListener('click', this.onCanvasClick);
    document.body.classList.remove('is-flying');
    this.paused = false;
    camera.fov = CAMERA.fov;
    camera.near = CAMERA.near;
    camera.updateProjectionMatrix();
  }

  /**
   * Mulai run baru. Dengan briefing (kecuali dimatikan di Pengaturan):
   * pesawat meluncur pelan dengan kamera sinematik sementara teks misi diketik.
   */
  private beginRun(withBriefing: boolean): void {
    const { ui, world, settings } = this.app;
    const briefing = withBriefing && !settings.get('skipBriefing');
    this.mission.reset(briefing ? 'briefing' : 'flight');
    this.failedShown = false;
    this.horizonTimer = 0;
    this.gravityWarnTimer = 0;
    this.spawn();
    ui.hud.reset();
    ui.hud.clearTransient();
    ui.failed.hide();
    if (briefing) {
      ui.only(ui.hud, ui.briefing);
      ui.hud.setMissionVisible(false);
      ui.hud.setClickToFly(false);
      ui.hud.clearTransient();
      ui.briefing.start();
      world.ship.controllable = false;
      world.ship.speed = world.ship.targetSpeed = BRIEFING_SPEED;
      world.ship.velocity.copy(world.ship.forward).multiplyScalar(BRIEFING_SPEED);
      world.rig.setMode('cinematic');
      world.rig.snap();
      this.app.input.exitPointerLock();
    } else {
      this.startFlight();
    }
  }

  /** Briefing selesai/dilewati: kembali ke titik awal, kamera belakang, kendali ke pemain. */
  private startFlight(): void {
    const { ui, world, input } = this.app;
    if (this.mission.stage === 'flight' && this.mission.stageTime > 0) return;
    this.mission.reset('flight');
    this.spawn();
    world.rig.setMode('chase');
    world.rig.snap();
    ui.only(ui.hud);
    ui.hud.setMissionVisible(true);
    ui.hud.setCameraMode('chase', false);
    ui.hud.showControlsHint();
    ui.hud.showPhaseBanner(1);
    ui.hud.setClickToFly(!input.pointerLocked);
    void input.requestPointerLock();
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
    if (this.mission.stage === 'briefing') {
      this.startFlight();
      return;
    }
    if (!this.paused && this.mission.stage === 'flight' && !this.app.input.pointerLocked) void this.app.input.requestPointerLock();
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
    if (this.mission.stage === 'flight') {
      ui.hud.setClickToFly(!input.pointerLocked);
      void input.requestPointerLock();
    }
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
    const mission = this.mission;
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
    const canPause = mission.stage === 'flight' || mission.stage === 'briefing';
    if (c.pausePressed && this.sinceToggle > 0.35 && canPause) {
      this.pause();
      world.update(dt, 0);
      return;
    }

    const ship = world.ship;
    const worldDt = dt * this.app.timeScale;
    world.rig.shakeScale = settings.get('cameraShake');

    switch (mission.stage) {
      case 'briefing': {
        // Autopilot pelan + kamera sinematik; Spasi/Enter melewati.
        const p = mission.stageTime / MISSION.briefingSeconds;
        ui.briefing.setProgress(p);
        mission.stageTime += dt;
        ship.update(dt, c, { sensitivity: 0, invertY: false, controlScale: 0 });
        ship.speed = BRIEFING_SPEED;
        world.rig.update(dt);
        world.update(dt, worldDt);
        if (c.confirmPressed || p >= 1) this.startFlight();
        break;
      }
      case 'flight': {
        if (c.cameraPressed) ui.hud.setCameraMode(world.rig.cycle());
        mission.preStep(dt);
        ship.update(dt, c, {
          sensitivity: settings.get('mouseSensitivity'),
          invertY: settings.get('invertY'),
          controlScale: mission.controlScale,
        });
        world.rig.update(dt);
        world.update(dt, worldDt);
        mission.postStep(dt);
        break;
      }
      case 'dying':
      case 'failed': {
        // Pesawat hancur: kamera tetap, puing & ledakan berlanjut.
        ship.updateEffects(dt);
        world.rig.update(dt);
        world.update(dt, worldDt);
        mission.postStep(dt);
        if (mission.stage === 'failed' && !this.failedShown) this.showFailed();
        break;
      }
      case 'horizon': {
        // Placeholder Sesi 4: sinematik event horizon & layar hasil menyusul di Sesi 6.
        ship.update(dt, c, { sensitivity: 0, invertY: false, controlScale: 0 });
        world.rig.update(dt);
        world.update(dt, worldDt);
        this.horizonTimer -= dt;
        if (this.horizonTimer <= 0) this.app.states.go('menu');
        break;
      }
    }
    this.gravityWarnTimer = Math.max(0, this.gravityWarnTimer - dt);
    this.updateHud(dt);
  }

  private showFailed(): void {
    const { ui, world, input } = this.app;
    this.failedShown = true;
    const m = this.mission;
    ui.failed.setStats({
      dataTB: world.cells.dataTB,
      cells: world.cells.collected,
      cellsTotal: CELLS.count,
      time: m.time,
      closestRs: m.closestRs,
      collisions: m.collisions,
    });
    ui.hud.setMissionVisible(false);
    ui.hud.setClickToFly(false);
    ui.hud.clearTransient();
    ui.failed.show();
    input.exitPointerLock();
  }

  private updateHud(dt: number): void {
    const { world, camera, ui, frameStats, settings } = this.app;
    const ship = world.ship;
    const mission = this.mission;
    const h = this.hud;
    const top = SHIP.maxSpeed * SHIP.boostMultiplier;
    const flying = mission.stage === 'flight';
    h.speed = ship.speed;
    h.speedT = Math.min(1, Math.max(0, (ship.speed - SHIP.minSpeed) / (top - SHIP.minSpeed)));
    h.targetT = Math.min(1, Math.max(0, (ship.targetSpeed - SHIP.minSpeed) / (top - SHIP.minSpeed)));
    h.boosting = ship.boosting;
    h.aim = flying ? project(ship.aimPoint(800, _s), camera, this.aim) : null;
    h.velocity = flying && ship.speed > 5 ? project(ship.velocityPoint(800, _s), camera, this.vel) : null;
    h.stickX = ship.stick.x;
    h.stickY = ship.stick.y;

    const m = this.missionHud;
    m.phase = mission.phase;
    m.hull = ship.hull;
    m.energy = ship.energy;
    m.dataTB = world.cells.dataTB;
    m.cells = world.cells.collected;
    m.distanceRs = mission.distanceRs;
    m.missionTime = mission.time;
    m.dilation = mission.dilation;
    m.fps = frameStats.fps;
    m.showFps = settings.get('showFps');
    m.warnHull = flying && ship.hull < 0.3;
    m.warnEnergy = flying && ship.energy < 0.02 && this.app.input.state.boost;
    m.warnGravity = flying && (this.gravityWarnTimer > 0 || mission.gravity > 30);
    m.warnProximity = flying && mission.proximity < Math.max(60, ship.speed * 0.45);
    m.warnCourse = flying && mission.distanceRs > 76;
    m.warnControl = flying && mission.controlScale < 0.95;
    markerFor(world.blackHole.position, camera, m.kala, 46);
    m.kala.visible = flying;
    const ci = flying ? world.cells.nearestAhead(ship.position, ship.forward, 4500, 0.35) : -1;
    if (ci >= 0) {
      const cp = world.cells.positions[ci];
      markerFor(cp, camera, m.cell, 40);
      m.cell.visible = true;
      m.cellDistance = cp.distanceTo(ship.position);
    } else {
      m.cell.visible = false;
    }
    ui.hud.update(dt, h, m);
  }
}

/** Proyeksikan titik dunia ke piksel layar; null jika di belakang kamera. */
function project(p: Vector3, camera: PerspectiveCamera, out: { x: number; y: number }): { x: number; y: number } | null {
  _p.copy(p).project(camera);
  if (_p.z > 1 || _p.z < -1) return null;
  out.x = (_p.x * 0.5 + 0.5) * window.innerWidth;
  out.y = (-_p.y * 0.5 + 0.5) * window.innerHeight;
  return out;
}

/**
 * Penanda target: di layar → posisi proyeksi; di luar layar/di belakang →
 * ditempel di tepi layar dengan sudut panah ke arah target.
 */
function markerFor(p: Vector3, camera: PerspectiveCamera, out: ScreenMarker, margin: number): void {
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  _c.copy(p).applyMatrix4(camera.matrixWorldInverse);
  const behind = _c.z > 0;
  _p.copy(p).project(camera);
  const sx = (_p.x * 0.5 + 0.5) * w;
  const sy = (-_p.y * 0.5 + 0.5) * hgt;
  if (!behind && sx >= margin && sx <= w - margin && sy >= margin && sy <= hgt - margin) {
    out.x = sx;
    out.y = sy;
    out.onScreen = true;
    out.angle = 0;
    return;
  }
  // Arah 2D dari tengah layar (ruang kamera: x kanan, y atas).
  let dx = _c.x;
  let dy = -_c.y;
  if (!behind) {
    dx = sx - w / 2;
    dy = sy - hgt / 2;
  }
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const hx = w / 2 - margin;
  const hy = hgt / 2 - margin;
  const k = Math.min(hx / Math.max(Math.abs(dx), 1e-6), hy / Math.max(Math.abs(dy), 1e-6));
  out.x = w / 2 + dx * k;
  out.y = hgt / 2 + dy * k;
  out.onScreen = false;
  out.angle = Math.atan2(dy, dx);
}
