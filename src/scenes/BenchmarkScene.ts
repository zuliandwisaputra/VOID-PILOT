import { Color, MathUtils, Vector3 } from 'three';
import { AutoDetect } from '../benchmark/AutoDetect';
import { BenchPath, SEGMENT_SECONDS } from '../benchmark/BenchPath';
import { BenchRecorder, benchScore, loadHistory, saveToHistory, type BenchRecord, type BenchSummary } from '../benchmark/BenchMetrics';
import { composeShareImage, downloadBlob } from '../benchmark/shareImage';
import { BENCH, CAMERA, HORIZON, SHIP } from '../config/constants';
import { PRESETS, type PresetId } from '../config/presets';
import type { App, StateId } from '../core/App';
import { Random } from '../core/Random';
import type { GameState } from '../core/StateMachine';
import type { BurstOptions } from '../world/particles/Effects';
import { segmentName, type BenchSystemInfo } from '../ui/BenchScreens';
import { fmt, getLanguage, t as tr } from '../ui/i18n';
import { orbitKala } from './MenuScene';

export type BenchPhase = 'intro' | 'warmup' | 'run' | 'results' | 'detect';

export interface BenchParams {
  /** 'detect' = deteksi preset otomatis (5 detik) lalu kembali. */
  mode?: 'bench' | 'detect';
  /** Setelah deteksi: menu biasa atau buka lagi Pengaturan. */
  then?: 'menu' | 'settings';
  /** Langsung mulai run (tanpa layar pembuka). */
  autostart?: boolean;
  /** Dipanggil saat deteksi selesai. */
  done?: () => void;
}

/** Langkah sampel jalur untuk tabel drift & koridor asteroid (detik jalur). */
const SAMPLE_STEP = 0.1;
const SAMPLES = Math.ceil(BENCH.durationSeconds / SAMPLE_STEP) + 2;
/** Jarak aman batu dari pesawat/kamera (meter, di luar radius batu). */
const CORRIDOR_CLEARANCE = SHIP.radius + 12;
/** Frame setelah pergantian segmen yang tidak dihitung (teleport, bukan beban render). */
const CUT_SKIP_FRAMES = 2;
/** Kartu judul segmen tampil selama ini (detik jalur). */
const CARD_SECONDS = 2.6;
/** Deteksi otomatis: jalur yang dipakai (segmen 1, sabuk asteroid). */
const DETECT_FROM = 6;
const DETECT_TO = 27;
/** Refresh rate umum untuk menandai FPS yang dibatasi vsync. */
const REFRESH_RATES = [30, 60, 75, 90, 100, 120, 144, 165, 240];

const EMBER = new Color(1, 0.45, 0.12).multiplyScalar(5);
const FLASH = new Color(1, 0.62, 0.3);
const DEBRIS: BurstOptions = {
  count: 34,
  speedMin: 18,
  speedMax: 95,
  color: EMBER,
  whiteMix: 0.5,
  sizeMin: 0.4,
  sizeMax: 1.5,
  lifeMin: 0.5,
  lifeMax: 1.5,
  drag: 0.5,
  spread: 0.55,
};

const _v = new Vector3();
const _w = new Vector3();
const _drift = new Vector3();
const _dir = new Vector3();

/**
 * VOID BENCH (PRD): kamera terbang otomatis di jalur tetap selama 90 detik
 * (sabuk asteroid → lensing penuh → event horizon), input mati & seed
 * terkunci. Mencatat frametime, menghitung skor dengan faktor preset,
 * menyimpan 10 hasil terakhir, dan bisa menyimpan hasil sebagai gambar.
 * Mode 'detect' memakai jalur yang sama untuk deteksi preset otomatis.
 */
export class BenchmarkScene implements GameState<StateId> {
  readonly id = 'benchmark' as const;
  readonly path: BenchPath;
  readonly recorder = new BenchRecorder();
  readonly detector = new AutoDetect();
  phase: BenchPhase = 'intro';
  /** Pengali kecepatan jalur (tes otomatis: > 1 memendekkan run). */
  speed = 1;
  /** Waktu jalur (detik). */
  time = 0;
  /** Hasil run terakhir. */
  result: { score: number; summary: BenchSummary; record: BenchRecord } | null = null;
  /** Ukuran PNG terakhir yang disimpan (tes). */
  lastShareBytes = 0;
  /** Jumlah asteroid yang disingkirkan dari jalur (debug). */
  corridorRemoved = 0;

  private warm = 0;
  private lastShot = -1;
  private lastSegment = -1;
  private skipFrames = 0;
  private burstDone = -1;
  private revealTime = 0;
  private orbitAngle = 0.6;
  private detectHold = 0;
  private params: BenchParams = {};
  private aborted = false;
  private readonly rng = new Random(BENCH.seed);
  private readonly driftTable = new Float32Array(SAMPLES * 3);
  private readonly centers = new Float32Array(SAMPLES * 3);
  private readonly probes = new Float32Array(SAMPLES * 6);
  private readonly drift = new Vector3();

  constructor(private readonly app: App) {
    this.path = new BenchPath(app.world.blackHole);
    const { ui } = app;
    ui.benchIntro.handlers = {
      start: () => this.startRun(),
      back: () => this.app.states.go('menu'),
      setPreset: (id) => {
        this.app.setPreset(id, true);
        this.showIntro();
      },
    };
    ui.benchResults.handlers = {
      save: () => this.saveImage(),
      again: () => this.startRun(),
      menu: () => this.app.states.go('menu'),
    };
  }

  enter(params: unknown): void {
    this.params = (params as BenchParams | undefined) ?? {};
    this.app.input.enabled = false;
    this.app.ui.fps.setSuppressed(true);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (this.params.mode === 'detect') this.startDetect();
    else if (this.params.autostart) this.startRun();
    else this.showIntro();
  }

  exit(): void {
    const { app } = this;
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.stopFlight();
    app.afterRender = null;
    app.input.enabled = true;
    app.ui.fps.setSuppressed(false);
    app.camera.clearViewOffset();
    app.resetAudioFrame();
    // Sabuk asteroid kembali utuh untuk misi.
    app.world.asteroids.reset();
    this.resetScreenEffects();
    this.phase = 'intro';
  }

  // ── Layar pembuka ───────────────────────────────────────────────────────
  private showIntro(): void {
    const { app } = this;
    this.stopFlight();
    this.phase = 'intro';
    const history = loadHistory();
    app.ui.benchIntro.setData(app.preset.id, this.systemInfo(), history[0] ?? null);
    app.ui.benchIntro.setNotice(this.aborted ? tr('bench.aborted') : '');
    this.aborted = false;
    app.ui.only(app.ui.benchIntro);
    app.resetAudioFrame();
  }

  private systemInfo(): BenchSystemInfo {
    return { gpu: this.app.caps.gpu, browser: this.app.caps.browser, resolution: this.app.resolutionText() };
  }

  // ── Persiapan penerbangan (run & deteksi) ───────────────────────────────
  private startFlight(startTime: number): void {
    const { world } = this.app;
    world.setGameplay(true);
    world.cells.setVisible(false);
    world.asteroids.reset();
    world.effects.clear();
    world.effects.reseed(BENCH.seed);
    this.rng.reset(BENCH.seed);
    this.path.prepare();
    this.prepareCorridor();
    this.path.evaluate(startTime);
    world.ship.spawn(this.path.shipPos, _v.copy(this.path.shipPos).add(this.path.shipFwd));
    world.ship.controllable = false;
    world.asteroidCenter = this.path.camPos;
    world.asteroidDrift = this.drift;
    world.rig.setScript(this.path, false);
    world.trail.clear();
    world.envProbe.invalidate();
    this.lastShot = this.path.shot;
    this.lastSegment = this.path.segment;
    this.burstDone = BenchPath.burstIndex(startTime);
    world.rig.cut();
    this.applyPath(0, false);
  }

  private stopFlight(): void {
    const { world } = this.app;
    world.rig.setScript(null, false);
    world.asteroidCenter = null;
    world.asteroidDrift = null;
    world.rig.rumble = 0;
    world.setGameplay(false);
    const cam = this.app.camera;
    cam.fov = CAMERA.fov;
    cam.near = CAMERA.near;
    cam.updateProjectionMatrix();
  }

  /**
   * Hitung sekali: drift orbit asteroid sepanjang jalur (tabel, supaya posisi
   * batu juga fungsi waktu jalur) dan singkirkan batu yang akan disinggung
   * pesawat atau kamera.
   */
  private prepareCorridor(): void {
    const { asteroids } = this.app.world;
    const path = this.path;
    _drift.set(0, 0, 0);
    for (let s = 0; s < SAMPLES; s++) {
      const t = Math.min(BENCH.durationSeconds, s * SAMPLE_STEP);
      path.evaluate(t);
      const s3 = s * 3;
      this.driftTable[s3] = _drift.x;
      this.driftTable[s3 + 1] = _drift.y;
      this.driftTable[s3 + 2] = _drift.z;
      this.centers[s3] = path.camPos.x;
      this.centers[s3 + 1] = path.camPos.y;
      this.centers[s3 + 2] = path.camPos.z;
      const p6 = s * 6;
      this.probes[p6] = path.shipPos.x;
      this.probes[p6 + 1] = path.shipPos.y;
      this.probes[p6 + 2] = path.shipPos.z;
      this.probes[p6 + 3] = path.camPos.x;
      this.probes[p6 + 4] = path.camPos.y;
      this.probes[p6 + 5] = path.camPos.z;
      asteroids.orbitVelocityAt(path.camPos, _w);
      _drift.addScaledVector(_w, SAMPLE_STEP);
    }
    this.corridorRemoved = asteroids.clearCorridor(SAMPLES, this.centers, this.driftTable, this.probes, 2, CORRIDOR_CLEARANCE);
  }

  private driftAt(t: number, out: Vector3): Vector3 {
    const f = MathUtils.clamp(t / SAMPLE_STEP, 0, SAMPLES - 1.001);
    const i = Math.floor(f);
    const k = f - i;
    const a = i * 3;
    const b = a + 3;
    const d = this.driftTable;
    return out.set(d[a] + (d[b] - d[a]) * k, d[a + 1] + (d[b + 1] - d[a + 1]) * k, d[a + 2] + (d[b + 2] - d[a + 2]) * k);
  }

  // ── Run ─────────────────────────────────────────────────────────────────
  private startRun(): void {
    const { ui } = this.app;
    this.result = null;
    this.recorder.reset();
    this.time = 0;
    this.warm = 0;
    this.skipFrames = 0;
    this.revealTime = 0;
    this.app.camera.clearViewOffset();
    this.resetScreenEffects();
    this.startFlight(0);
    this.phase = 'warmup';
    ui.benchRun.reset();
    ui.only(ui.benchRun);
  }

  private abort(hidden: boolean): void {
    this.aborted = hidden;
    this.resetScreenEffects();
    this.showIntro();
  }

  private readonly onVisibility = (): void => {
    if (document.hidden && (this.phase === 'warmup' || this.phase === 'run')) this.abort(true);
  };

  update(dt: number): void {
    const { app } = this;
    const esc = app.input.state.pausePressed;
    switch (this.phase) {
      case 'intro':
        if (esc) {
          app.states.go('menu');
          return;
        }
        this.updateOrbit(dt, true);
        break;
      case 'warmup':
      case 'run':
        if (esc) {
          this.abort(false);
          return;
        }
        this.updateRun();
        break;
      case 'results':
        if (esc) {
          app.states.go('menu');
          return;
        }
        this.updateResults(dt);
        break;
      case 'detect':
        this.updateDetect();
        break;
    }
    this.updateAudio();
  }

  private updateRun(): void {
    const { app } = this;
    const frameMs = app.frameMs;
    const sec = Math.min(frameMs / 1000, 0.5);
    const overlay = app.ui.benchRun;
    if (this.phase === 'warmup') {
      // Pemanasan: jalur diam di awal (shader & cache GPU siap), tidak diukur.
      this.warm += sec;
      overlay.setCountdown(BENCH.warmupSeconds - this.warm);
      this.applyPath(sec, false);
      overlay.update(0, 0, app.frameStats.fps, app.frameStats.frameMs, false);
      if (this.warm >= BENCH.warmupSeconds) {
        this.phase = 'run';
        overlay.setCountdown(0);
      }
      return;
    }
    // Frame yang baru selesai: catat di segmen tempat ia dirender.
    if (this.skipFrames > 0) this.skipFrames--;
    else this.recorder.push(frameMs, this.time, this.path.segment);
    this.time += sec * this.speed;
    if (this.time >= BENCH.durationSeconds) {
      this.finish();
      return;
    }
    this.path.evaluate(this.time);
    this.applyPath(sec * this.speed, true);
    const segT = this.time - this.path.segment * SEGMENT_SECONDS;
    overlay.update(this.time, this.path.segment, app.frameStats.fps, app.frameStats.frameMs, segT < CARD_SECONDS);
  }

  /**
   * Terapkan jalur ke dunia: pesawat, kamera, asteroid, efek. `dtPath` =
   * detik jalur yang berlalu (0 saat pemanasan: dunia diam, mesin tetap hidup).
   */
  private applyPath(dtPath: number, advance: boolean): void {
    const { world } = this.app;
    const path = this.path;
    const ship = world.ship;
    ship.setPose(path.shipPos, path.shipFwd, path.shipUp, path.shipVel);
    ship.thrust = path.thrust;
    ship.boost = path.boost;
    this.driftAt(path.t, this.drift);

    if (path.shot !== this.lastShot) {
      this.lastShot = path.shot;
      world.rig.cut();
    }
    if (path.segment !== this.lastSegment) {
      this.lastSegment = path.segment;
      world.trail.clear();
      world.envProbe.invalidate();
      this.skipFrames = CUT_SKIP_FRAMES;
    }
    if (advance) this.fireBursts();

    const worldDt = advance ? dtPath * path.dilation : 0;
    ship.updateEffects(Math.max(dtPath, 1 / 120) * path.dilation);
    world.rig.rumble = path.rumble;
    world.rig.update(dtPath);
    world.update(dtPath, worldDt);
    const post = world.post;
    post.horizon.redshift = path.redshift;
    post.horizon.whiteout = path.whiteout;
    post.caStrength = path.ca;
  }

  /** Debris terbakar di segmen 3, dijadwalkan per waktu jalur (identik tiap run). */
  private fireBursts(): void {
    const target = BenchPath.burstIndex(this.path.t);
    if (target <= this.burstDone) return;
    const { world } = this.app;
    const out = this.path.outward;
    while (this.burstDone < target) {
      this.burstDone++;
      const rng = this.rng;
      _v.set(rng.range(-1, 1), rng.range(-0.6, 0.6), rng.range(-1, 1)).normalize().multiplyScalar(rng.range(26, 70)).add(this.path.shipPos);
      // Percikan terseret ke dalam (menuju KALA).
      _dir.copy(out).negate();
      DEBRIS.direction = _dir;
      world.effects.burst(_v, DEBRIS);
      if (this.burstDone % 5 === 0) world.effects.flash(_v, FLASH, rng.range(10, 18), 5, 0.45);
    }
  }

  private finish(): void {
    const { app } = this;
    const summary = this.recorder.summary();
    const o = summary.overall;
    const preset = app.preset;
    const score = benchScore(o.avgFps, o.low1Fps, preset.benchmarkFactor);
    const sys = this.systemInfo();
    const record: BenchRecord = {
      score,
      preset: preset.id,
      avgFps: round(o.avgFps, 2),
      low1Fps: round(o.low1Fps, 2),
      minFps: round(o.minFps, 2),
      avgMs: round(o.avgMs, 3),
      segmentFps: summary.segments.map((s) => round(s.avgFps, 2)),
      gpu: sys.gpu,
      browser: sys.browser,
      resolution: sys.resolution,
      date: new Date().toISOString(),
    };
    const history = saveToHistory(record);
    this.result = { score, summary, record };
    const vsyncLimited = REFRESH_RATES.some((hz) => Math.abs(o.avgFps - hz) / hz < 0.03) && o.low1Fps > o.avgFps * 0.8;
    app.ui.benchResults.setData({
      score,
      summary,
      preset: preset.id,
      sys,
      graph: this.recorder,
      history,
      vsyncLimited,
    });
    this.stopFlight();
    this.phase = 'results';
    this.revealTime = 0;
    this.orbitAngle = 0.6;
    app.world.post.motionBlur?.reset();
    app.ui.only(app.ui.benchResults);
    this.updateResults(0);
  }

  private updateResults(dt: number): void {
    this.revealTime += dt;
    this.updateOrbit(dt, false);
    // Layar putih dari akhir segmen 3 memudar ke pemandangan KALA.
    this.app.world.post.horizon.whiteout = 1 - MathUtils.smootherstep(this.revealTime, 0, HORIZON.revealSeconds);
    this.app.ui.benchResults.update(dt);
  }

  /** Kamera mengorbit KALA (latar layar pembuka & hasil). */
  private updateOrbit(dt: number, offset: boolean): void {
    const { camera, world } = this.app;
    this.orbitAngle += dt * 0.012;
    orbitKala(camera, world.blackHole.rs, this.orbitAngle);
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    if (offset) camera.setViewOffset(w, hgt, w > 900 ? -w * 0.17 : 0, 0, w, hgt);
    else camera.clearViewOffset();
    world.update(dt, dt);
  }

  private resetScreenEffects(): void {
    const post = this.app.world.post;
    post.horizon.redshift = 0;
    post.horizon.whiteout = 0;
    post.caStrength = 0;
  }

  private updateAudio(): void {
    const af = this.app.audioFrame;
    const flying = this.phase === 'warmup' || this.phase === 'run';
    af.engine = flying;
    af.thrust = this.path.thrust;
    af.boost = this.path.boost;
    af.speed = flying ? MathUtils.clamp(this.path.shipVel.length() / (SHIP.maxSpeed * SHIP.boostMultiplier), 0, 1) : 0;
    af.proximity = flying ? this.path.proximity : 0;
    af.pitch = flying ? this.path.dilation : this.phase === 'results' ? MathUtils.lerp(0.05, 1, MathUtils.smoothstep(this.revealTime, 0.3, 4)) : 1;
    af.alarm = false;
    af.paused = false;
  }

  // ── Simpan sebagai gambar ───────────────────────────────────────────────
  private saveImage(): void {
    const { app } = this;
    const res = this.result;
    if (!res) return;
    app.ui.benchResults.setSaving(true);
    // Ambil gambar kanvas tepat setelah frame berikutnya dirender (tanpa preserveDrawingBuffer).
    app.afterRender = () => {
      app.afterRender = null;
      const src = app.renderer.canvas;
      const snap = document.createElement('canvas');
      const k = Math.min(1, 1600 / Math.max(1, src.width));
      snap.width = Math.max(1, Math.round(src.width * k));
      snap.height = Math.max(1, Math.round(src.height * k));
      snap.getContext('2d')?.drawImage(src, 0, 0, snap.width, snap.height);
      void this.composeAndDownload(snap, res);
    };
  }

  private async composeAndDownload(snap: HTMLCanvasElement, res: NonNullable<BenchmarkScene['result']>): Promise<void> {
    const { app } = this;
    const o = res.summary.overall;
    const p = PRESETS[res.record.preset];
    try {
      const blob = await composeShareImage(snap, {
        score: fmt(res.score),
        formula: `(0,7 × ${fmt(o.avgFps, 1)} + 0,3 × ${fmt(o.low1Fps, 1)}) × 100 × ${fmt(p.benchmarkFactor, 2)} ${p.label}`,
        title: 'VOID BENCH',
        subtitle: `VOID PILOT · ${new Date(res.record.date).toLocaleString(getLanguage() === 'id' ? 'id-ID' : 'en-US', { dateStyle: 'long', timeStyle: 'short' })}`,
        metrics: [
          { label: tr('bench.avg'), value: fmt(o.avgFps, 1) },
          { label: tr('bench.low'), value: fmt(o.low1Fps, 1) },
          { label: tr('bench.min'), value: fmt(o.minFps, 1) },
          { label: tr('bench.frametime'), value: `${fmt(o.avgMs, 2)} ms` },
        ],
        system: [
          { label: tr('bench.gpu'), value: res.record.gpu },
          { label: tr('bench.browser'), value: res.record.browser },
          { label: tr('bench.resolution'), value: res.record.resolution },
          { label: tr('bench.preset'), value: `${p.label} ×${fmt(p.benchmarkFactor, 2)}` },
        ],
        graph: this.recorder,
        segmentNames: [0, 1, 2].map(segmentName),
        segmentFps: res.summary.segments.map((s) => s.avgFps),
        fpsUnit: 'FPS',
        format: (v) => fmt(v, 1),
      });
      this.lastShareBytes = blob.size;
      downloadBlob(blob, `void-bench-${res.score}-${res.record.preset}.png`);
    } catch (err) {
      console.warn('Gagal menyimpan gambar hasil', err);
    } finally {
      app.ui.benchResults.setSaving(false);
    }
  }

  // ── Deteksi preset otomatis ─────────────────────────────────────────────
  private startDetect(): void {
    const { app } = this;
    this.phase = 'detect';
    this.detectHold = 0;
    this.time = DETECT_FROM;
    app.ui.only(app.ui.calibration);
    this.detector.start((id: PresetId) => {
      this.app.setPreset(id, false);
      // Jumlah asteroid berubah per preset: siapkan ulang jalur & koridor.
      this.startFlight(this.time);
    });
  }

  private updateDetect(): void {
    const { app } = this;
    const sec = Math.min(app.frameMs / 1000, 0.5);
    if (!this.detector.done) this.detector.update(app.frameMs);
    this.time += sec;
    if (this.time > DETECT_TO) this.time = DETECT_FROM;
    this.path.evaluate(this.time);
    this.applyPath(sec, true);
    const st = this.detector.state;
    app.ui.calibration.update(st.progress, PRESETS[st.testing].label, st.result ? PRESETS[st.result].label : null);
    if (!this.detector.done) return;
    this.detectHold += sec;
    if (this.detectHold < 1.1) return;
    app.settings.set('autoDetectDone', true);
    const then = this.params.then ?? 'menu';
    const done = this.params.done;
    app.states.go('menu');
    if (then === 'settings') app.ui.settingsScreen.open(() => app.ui.only(app.ui.menu));
    done?.();
  }
}

function round(v: number, digits: number): number {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
}
