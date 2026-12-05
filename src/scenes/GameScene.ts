import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { downloadBlob } from '../benchmark/shareImage';
import { CAMERA, CELLS, HORIZON, MISSION, SHIP, STORAGE_KEYS } from '../config/constants';
import { PHOTO } from '../config/presets';
import type { App, StateId } from '../core/App';
import { FrameRecorder } from '../core/FrameRecorder';
import type { GameState } from '../core/StateMachine';
import { horizonProximity } from '../gameplay/gravity';
import { Mission } from '../gameplay/Mission';
import { PhotoCamera } from '../gameplay/PhotoCamera';
import { computeScore } from '../gameplay/score';
import type { CinematicHudData, FlightHudData, MissionHudData, ScreenMarker } from '../ui/HudScreen';
import { fmt, t } from '../ui/i18n';
import { orbitKala } from './MenuScene';

const _p = new Vector3();
const _s = new Vector3();
const _c = new Vector3();

/** Kecepatan autopilot saat briefing (m/s). */
const BRIEFING_SPEED = 45;

/**
 * Misi utama: briefing → Fase 1 (sabuk asteroid) → Fase 2 (medan gravitasi)
 * → Fase 3 (event horizon: kendali berkurang, lalu sinematik terjun ke
 * horizon) → layar memutih → layar hasil. Hull 0% → pesawat pecah & meledak →
 * layar "Misi Gagal" (Ulangi kembali ke briefing, atau Menu).
 */
export class GameScene implements GameState<StateId> {
  readonly id = 'game' as const;
  readonly mission: Mission;
  private paused = false;
  /** Waktu (detik) sejak terakhir jeda/lanjut — mencegah Esc ganda saat lepas pointer lock. */
  private sinceToggle = 10;
  private failedShown = false;
  private resultsShown = false;
  /** Sudah memicu suara cahaya putih di sinematik. */
  private whiteCue = false;
  /** Waktu sejak layar hasil muncul (layar putih memudar). */
  private revealTime = 0;
  private orbitAngle = 0;
  /** Frametime selama misi (statistik FPS di layar hasil). */
  private readonly recorder = new FrameRecorder();
  private readonly cineHud: CinematicHudData = {
    letterbox: 0,
    caption: 'none',
    uplink: 0,
    dataTB: 0,
    dilation: 1,
    distanceRs: 1,
    skippable: false,
  };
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
  /** Photo mode (P2): kamera bebas saat jeda. */
  readonly photo: PhotoCamera;
  private photoActive = false;
  /** Frame tersisa sebelum screenshot resolusi tinggi diambil (−1 = tidak sedang mengambil). */
  private photoCountdown = -1;
  /** Ukuran PNG terakhir (byte), untuk tes. */
  lastPhotoBytes = 0;

  constructor(private readonly app: App) {
    this.mission = new Mission(app.world);
    this.photo = new PhotoCamera(app.renderer.canvas);
    const audio = app.audio;
    this.mission.on('phase', (p) => {
      this.app.ui.hud.showPhaseBanner(p);
      audio.phase(p);
      if (p === 2) this.gravityWarnTimer = 6;
    });
    this.mission.on('hit', ({ damage }) => {
      this.app.ui.hud.flashHit(0.35 + damage * 1.8);
      this.app.ui.hud.showToast(`${t('hud.hit')} · −${Math.round(damage * 100)}% ${t('hud.hull')}`, 1.4);
      audio.impact(0.25 + damage * 2.2);
    });
    this.mission.on('cell', ({ value }) => {
      this.app.ui.hud.showToast(`${t('hud.cellPickup')} · +${fmt(value)} TB · ${t('hud.energyGain')} +${Math.round(CELLS.energy * 100)}%`, 2.2);
      audio.cell();
    });
    this.mission.on('death', () => {
      this.app.ui.hud.flashHit(1.4);
      audio.explosion();
    });
    this.mission.on('secondary', (power) => audio.impact(power * 0.8));
    this.mission.on('horizon', () => {
      const { hud } = this.app.ui;
      hud.clearTransient();
      hud.setClickToFly(false);
      hud.setCinematic(true);
      audio.horizonStart();
    });
    this.mission.on('complete', () => this.showResults());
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
    ui.results.handlers = {
      again: () => this.beginRun(true),
      menu: () => this.app.states.go('menu'),
    };
    ui.pause.handlers = {
      resume: () => this.resume(),
      restart: () => {
        this.resume();
        this.beginRun(false);
      },
      photo: () => this.enterPhoto(),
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
    if (this.photoActive) this.exitPhoto(false);
    this.mission.horizon.stop();
    this.resetScreenEffects();
    this.app.audio.horizonStop(0.4);
    this.app.resetAudioFrame();
    ui.hud.setCinematic(false);
    ui.results.handlers = null;
    camera.clearViewOffset();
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
    this.app.camera.clearViewOffset();
    world.setGameplay(true);
    this.mission.reset(briefing ? 'briefing' : 'flight');
    this.failedShown = false;
    this.resultsShown = false;
    this.whiteCue = false;
    this.gravityWarnTimer = 0;
    this.recorder.reset();
    this.resetScreenEffects();
    this.app.audio.horizonStop(0.3);
    this.spawn();
    ui.hud.reset();
    ui.hud.clearTransient();
    ui.hud.setCinematic(false);
    ui.failed.hide();
    ui.results.hide();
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

  // ── Photo mode ─────────────────────────────────────────────────────────

  private enterPhoto(): void {
    if (this.photoActive || !this.paused) return;
    const { ui, world, camera, input } = this.app;
    this.photoActive = true;
    this.photoCountdown = -1;
    input.exitPointerLock();
    // Lepas fokus tombol Jeda supaya Enter tidak "mengklik" tombol yang tersembunyi.
    (document.activeElement as HTMLElement | null)?.blur();
    ui.pause.hide();
    ui.hud.setClickToFly(false);
    ui.hud.root.classList.add('is-hidden-by-photo');
    ui.photo.show();
    world.rig.rumble = 0;
    this.photo.begin(camera, world.ship.position);
    world.rig.setScript(this.photo, false);
  }

  private exitPhoto(showPause = true): void {
    const { ui, world, renderer } = this.app;
    this.photoActive = false;
    if (this.photoCountdown >= 0) {
      this.photoCountdown = -1;
      this.app.afterRender = null;
      renderer.setExtraScale(1);
    }
    this.photo.end();
    // Kembali ke kamera pesawat dengan transisi halus saat permainan dilanjutkan.
    world.rig.setScript(null, true);
    ui.photo.hide();
    ui.hud.root.classList.remove('is-hidden-by-photo');
    this.sinceToggle = 0;
    if (showPause) ui.pause.show();
  }

  private updatePhoto(dt: number): void {
    const { input, world } = this.app;
    const c = input.state;
    const capturing = this.photoCountdown >= 0;
    if (!capturing) {
      if (c.pausePressed) {
        this.exitPhoto();
        world.update(dt, 0);
        return;
      }
      if (c.confirmPressed) this.capturePhoto();
      else this.photo.update(dt, input);
    }
    world.rig.update(dt);
    world.update(dt, 0);
  }

  /**
   * Screenshot resolusi tinggi: render ulang dengan pengali resolusi sementara
   * (sisi terpanjang ±4K, lihat PHOTO di presets.ts), ambil kanvas tepat setelah
   * frame dirender, lalu kembalikan resolusi.
   */
  private capturePhoto(): void {
    const { app } = this;
    const r = app.renderer;
    const longSide = Math.max(window.innerWidth, window.innerHeight) * r.pixelRatio;
    r.setExtraScale(MathUtils.clamp(PHOTO.targetLongSide / Math.max(1, longSide), 1, PHOTO.maxExtraScale));
    app.world.post.motionBlur?.reset();
    app.ui.photo.setBusy(true);
    this.photoCountdown = PHOTO.settleFrames;
    app.afterRender = () => {
      if (this.photoCountdown-- > 0) return;
      app.afterRender = null;
      const src = r.canvas;
      const snap = document.createElement('canvas');
      snap.width = src.width;
      snap.height = src.height;
      snap.getContext('2d')?.drawImage(src, 0, 0);
      r.setExtraScale(1);
      this.photoCountdown = -1;
      snap.toBlob((blob) => {
        app.ui.photo.setBusy(false);
        if (!blob) return;
        this.lastPhotoBytes = blob.size;
        // Jam lokal pemain (bukan UTC), mis. void-pilot-20261205-213015.png.
        const d = new Date();
        const p2 = (n: number) => String(n).padStart(2, '0');
        const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
        downloadBlob(blob, `void-pilot-${stamp}.png`);
        if (this.photoActive) app.ui.photo.saved(snap.width, snap.height);
      }, 'image/png');
    };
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
    this.app.audioFrame.paused = this.paused;

    if (this.paused) {
      if (this.photoActive) {
        this.updatePhoto(dt);
        return;
      }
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
    // F: langsung ke photo mode (waktu membeku).
    if (c.photoPressed && canPause) {
      this.pause();
      this.enterPhoto();
      world.update(dt, 0);
      return;
    }

    const ship = world.ship;
    let worldDt = dt * this.app.timeScale;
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
        // Dilatasi waktu: dunia di sekitar (asteroid, partikel, piringan) melambat.
        worldDt *= mission.dilation;
        world.rig.update(dt);
        world.update(dt, worldDt);
        mission.postStep(dt, worldDt);
        if (mission.stage === 'flight' && mission.phase === 3) {
          world.rig.rumble = Math.max(world.rig.rumble, 0.35 + horizonProximity(mission.distanceRs) * 0.9);
        }
        this.recorder.push(this.app.frameMs);
        break;
      }
      case 'dying':
      case 'failed': {
        // Pesawat pecah: gerak lambat sesaat setelah ledakan, lalu normal.
        if (mission.stage === 'dying') worldDt *= 0.22 + 0.78 * MathUtils.smoothstep(mission.stageTime, 0.1, 1.3);
        ship.updateEffects(dt);
        world.rig.update(dt);
        world.update(dt, worldDt);
        mission.postStep(dt, worldDt);
        if (mission.stage === 'failed' && !this.failedShown) this.showFailed();
        break;
      }
      case 'horizon': {
        // Sinematik event horizon: skrip menggerakkan pesawat & kamera.
        const h = mission.horizon;
        if (c.confirmPressed && h.time > 1.2) h.skip();
        mission.stepHorizon(dt);
        if (mission.stage !== 'horizon') {
          this.updateComplete(dt);
          break;
        }
        if (!this.whiteCue && h.time >= HORIZON.whiteStart) {
          this.whiteCue = true;
          this.app.audio.horizonWhite(HORIZON.whiteFull - HORIZON.whiteStart);
        }
        worldDt *= mission.dilation;
        ship.updateEffects(worldDt);
        world.rig.update(dt);
        world.update(dt, worldDt);
        this.recorder.push(this.app.frameMs);
        break;
      }
      case 'complete': {
        this.updateComplete(dt);
        break;
      }
    }
    this.gravityWarnTimer = Math.max(0, this.gravityWarnTimer - dt);
    this.applyScreenEffects();
    this.updateAudio();
    if (mission.stage !== 'complete') this.updateHud(dt);
    if (mission.stage === 'horizon') this.updateCinematicHud();
  }

  // ── Event horizon & layar hasil ────────────────────────────────────────

  /** Sinematik selesai (layar putih penuh): hitung skor & tampilkan hasil. */
  private showResults(): void {
    if (this.resultsShown) return;
    this.resultsShown = true;
    const { ui, world, input, camera, audio } = this.app;
    const m = this.mission;
    const dataTB = world.cells.dataTB;
    const score = computeScore({ dataTB, closestRs: m.closestRs, collisions: m.collisions });
    let best = 0;
    try {
      best = Number(localStorage.getItem(STORAGE_KEYS.bestScore) ?? 0) || 0;
    } catch {
      /* storage tidak tersedia */
    }
    const newBest = score.total > best;
    if (newBest) {
      best = score.total;
      try {
        localStorage.setItem(STORAGE_KEYS.bestScore, String(best));
      } catch {
        /* abaikan */
      }
    }
    ui.results.setData({
      score,
      dataTB,
      cells: world.cells.collected,
      cellsTotal: CELLS.count,
      shipTime: m.time,
      realTime: m.realTime,
      closestRs: m.closestRs,
      collisions: m.collisions,
      fps: this.recorder.summary(),
      preset: this.app.preset.label,
      best,
      newBest,
    });
    // Di balik layar putih: dunia kembali ke pemandangan KALA dari jauh.
    m.horizon.stop();
    world.setGameplay(false);
    world.rig.rumble = 0;
    camera.fov = CAMERA.fov;
    camera.near = CAMERA.near;
    camera.updateProjectionMatrix();
    this.revealTime = 0;
    this.orbitAngle = 0.9;
    this.updateComplete(0);
    world.post.motionBlur?.reset();
    ui.hud.setCinematic(false);
    ui.hud.clearTransient();
    ui.only(ui.results);
    input.exitPointerLock();
    audio.horizonStop(2.8);
  }

  /** Layar hasil: kamera mengorbit pelan, layar putih memudar. */
  private updateComplete(dt: number): void {
    const { world, camera, ui } = this.app;
    this.revealTime += dt;
    this.orbitAngle += dt * 0.012;
    orbitKala(camera, world.blackHole.rs, this.orbitAngle);
    // KALA digeser ke kanan supaya tampak di samping panel hasil.
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    camera.setViewOffset(w, hgt, w > 1100 ? -w * 0.2 : 0, 0, w, hgt);
    world.update(dt, dt);
    ui.results.update(dt);
  }

  /** Redshift, chromatic aberration & layar putih sesuai jarak/tahap. */
  private applyScreenEffects(): void {
    const post = this.app.world.post;
    const m = this.mission;
    let red = 0;
    let ca = 0;
    let white = 0;
    if (m.stage === 'horizon') {
      red = m.horizon.redshift;
      ca = m.horizon.ca;
      white = m.horizon.whiteout;
    } else if (m.stage === 'complete') {
      white = 1 - MathUtils.smootherstep(this.revealTime, 0, HORIZON.revealSeconds);
    } else {
      const prox = horizonProximity(m.distanceRs);
      red = MathUtils.smoothstep(prox, 0.3, 1) * 0.75;
      ca = Math.pow(prox, 1.6) * 0.85;
    }
    post.horizon.redshift = red;
    post.horizon.whiteout = white;
    post.caStrength = ca;
  }

  private resetScreenEffects(): void {
    const post = this.app.world.post;
    post.horizon.redshift = 0;
    post.horizon.whiteout = 0;
    post.caStrength = 0;
  }

  /** Isi keadaan audio frame ini (mesin, nada/dilatasi, alarm). */
  private updateAudio(): void {
    const af = this.app.audioFrame;
    const ship = this.app.world.ship;
    const m = this.mission;
    const stage = m.stage;
    af.engine = ship.alive && (stage === 'flight' || stage === 'briefing' || stage === 'horizon');
    af.thrust = ship.thrust;
    af.speed = MathUtils.clamp((ship.speed - SHIP.minSpeed) / (SHIP.maxSpeed * SHIP.boostMultiplier - SHIP.minSpeed), 0, 1);
    af.boost = ship.boost;
    af.proximity = stage === 'flight' || stage === 'horizon' ? horizonProximity(m.distanceRs) : 0;
    af.alarm = stage === 'flight' && ship.hull < 0.3;
    if (stage === 'complete') af.pitch = MathUtils.lerp(0.05, 1, MathUtils.smoothstep(this.revealTime, 0.3, HORIZON.revealSeconds + 1.5));
    else af.pitch = stage === 'flight' || stage === 'horizon' ? m.dilation : 1;
  }

  private updateCinematicHud(): void {
    const h = this.mission.horizon;
    const d = this.cineHud;
    d.letterbox = h.letterbox;
    d.caption = h.caption;
    d.uplink = h.uplink;
    d.dataTB = this.app.world.cells.dataTB;
    d.dilation = h.dilation;
    d.distanceRs = h.distanceRs;
    d.skippable = h.time > 1.2 && h.time < HORIZON.whiteStart;
    this.app.ui.hud.updateCinematic(d);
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
