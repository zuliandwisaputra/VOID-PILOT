import { Vector3, type Mesh, type Object3D } from 'three';
import { loadHistory } from '../benchmark/BenchMetrics';
import { MISSION, STORAGE_KEYS } from '../config/constants';
import { buildPlaceholderShip } from '../world/ship/ShipModel';
import type { App } from './App';

const _v = new Vector3();
const _t = new Vector3();

/**
 * API kecil di `window.__VOID__` untuk tes otomatis (Playwright) dan debugging
 * dari console browser.
 */
/** Jumlah segitiga semua mesh di bawah `root` (untuk tes model pesawat). */
function countTriangles(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const g = (o as Mesh).isMesh ? (o as Mesh).geometry : null;
    if (g) n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return n;
}

export function installDebugApi(app: App): void {
  const api = {
    app,
    state: () => app.states.current,
    preset: () => app.preset.id,
    setPreset: (id: Parameters<App['setPreset']>[0]) => app.setPreset(id),
    fps: () => ({ fps: app.frameStats.fps, low1: app.frameStats.low1, ms: app.frameStats.frameMs }),
    go: (id: Parameters<App['states']['go']>[0], params?: unknown) => app.states.go(id, params),
    /**
     * Hentikan loop, jalankan `frames` frame dengan dt tetap, lalu kembalikan
     * isi canvas sebagai data URL PNG (untuk screenshot deterministik).
     */
    capture: (frames = 1, dt = 1 / 60): string => {
      app.loop.stop();
      for (let i = 0; i < frames; i++) app.loop.step(dt);
      return app.renderer.canvas.toDataURL('image/png');
    },
    resume: () => app.loop.start(),
    /** Status pesawat untuk tes kontrol. */
    ship: () => {
      const s = app.world.ship;
      return {
        x: s.position.x,
        y: s.position.y,
        z: s.position.z,
        speed: s.speed,
        targetSpeed: s.targetSpeed,
        boost: s.boost,
        energy: s.energy,
        forward: s.forward.toArray(),
        up: s.up.toArray(),
        camera: app.world.rig.mode,
        fov: app.camera.fov,
        /** 'ship-gltf' = model Blender, 'ship-placeholder' = cadangan. */
        model: s.model.root.name,
        triangles: countTriangles(s.model.exterior),
      };
    },
    /** Ganti model pesawat (perbandingan performa): 'gltf' = Blender, 'placeholder' = cadangan. */
    shipModel: async (kind: 'gltf' | 'placeholder') => {
      const ship = app.world.ship;
      if (kind === 'placeholder') ship.setModel(buildPlaceholderShip());
      else await ship.loadModel();
      return ship.model.root.name;
    },
    /** Gerakkan mouse sintetis (piksel) — tes kontrol tanpa Pointer Lock. */
    mouse: (dx: number, dy: number) => app.input.injectMouse(dx, dy),
    /** Status misi (tahap, fase, hull, data, dsb.). */
    mission: () => {
      const m = app.gameScene.mission;
      const w = app.world;
      return {
        stage: m.stage,
        phase: m.phase,
        distanceRs: m.distanceRs,
        hull: w.ship.hull,
        energy: w.ship.energy,
        dataTB: w.cells.dataTB,
        cells: w.cells.collected,
        collisions: m.collisions,
        time: m.time,
        realTime: m.realTime,
        gravity: m.gravity,
        dilation: m.dilation,
        closestRs: m.closestRs,
        controlScale: m.controlScale,
        horizonTime: m.horizon.time,
        shot: m.horizon.shot,
        whiteout: m.horizon.whiteout,
        uplink: m.horizon.uplink,
        wreck: w.ship.wreck.active,
        asteroids: w.asteroids.stats,
      };
    },
    /** Mulai sinematik event horizon dari posisi sekarang (tes). */
    horizon: () => {
      app.gameScene.mission.beginHorizon();
      return app.gameScene.mission.stage;
    },
    /** Status audio: 'locked' sebelum interaksi pertama, lalu 'running'. */
    audio: () => ({ state: app.audio.state, muted: app.audio.muted, ...app.audio.meter(), ...app.audioFrame }),
    /** Status VOID BENCH. */
    bench: () => {
      const b = app.benchScene;
      const r = b.result;
      return {
        phase: b.phase,
        time: b.time,
        segment: b.path.segment,
        shot: b.path.shot,
        frames: b.recorder.count,
        removed: b.corridorRemoved,
        shareBytes: b.lastShareBytes,
        detect: { ...b.detector.state, measured: { ...b.detector.measured } },
        score: r?.score ?? 0,
        overall: r?.summary.overall ?? null,
        segments: r?.summary.segments ?? null,
        history: loadHistory(),
      };
    },
    /** Mulai VOID BENCH langsung. `speed` > 1 memendekkan run (tes). */
    benchStart: (speed = 1) => {
      app.benchScene.speed = speed;
      app.states.go('benchmark', { autostart: true });
    },
    /** Jalankan deteksi preset otomatis. */
    autoDetect: () => app.runAutoDetect('menu'),
    /** Pose jalur benchmark di waktu t (tes determinisme). */
    benchPose: (t: number) => {
      const p = app.benchScene.path;
      p.prepare();
      p.evaluate(t);
      return { ship: p.shipPos.toArray(), cam: p.camPos.toArray(), fov: p.fov, segment: p.segment, shot: p.shot, r: p.distanceRs };
    },
    /** Status photo mode. */
    photo: () => {
      const g = app.gameScene;
      const p = g.photo;
      return {
        active: app.ui.photo.visible,
        yaw: p.yaw,
        pitch: p.pitch,
        distance: p.distance,
        target: p.target.toArray(),
        camera: app.camera.position.toArray(),
        bytes: g.lastPhotoBytes,
        canvas: [app.renderer.canvas.width, app.renderer.canvas.height],
      };
    },
    /** Seret/zoom sintetis untuk kamera foto (tes). */
    photoDrag: (dx: number, dy: number, wheel = 0) => app.gameScene.photo.inject(dx, dy, wheel),
    /** Skor terbaik tersimpan. */
    best: () => Number(localStorage.getItem(STORAGE_KEYS.bestScore) ?? 0) || 0,
    /** Efek layar (redshift, whiteout, chromatic aberration). */
    screenFx: () => {
      const p = app.world.post;
      const u = p.horizon.uniforms;
      return { redshift: u.get('uRedshift')!.value as number, whiteout: u.get('uWhiteout')!.value as number, ca: p.caStrength };
    },
    /** Pindahkan pesawat ke jarak `rs` (Rs) di jalur misi, menghadap KALA. */
    teleport: (rs: number) => {
      const w = app.world;
      const r = w.blackHole.rs;
      _v.set(0, MISSION.startHeightRs * r, MISSION.startDistanceRs * r).multiplyScalar(rs / MISSION.startDistanceRs);
      w.ship.spawn(_v, w.blackHole.position);
      w.rig.snap();
      w.trail.clear();
    },
    /** Mode kebal (tes kontrol tanpa gangguan asteroid). */
    god: (on = true) => {
      app.gameScene.mission.god = on;
    },
    setHull: (v: number) => {
      app.world.ship.hull = v;
    },
    /** Arahkan pesawat ke asteroid besar terdekat (tes tabrakan). */
    ram: (minRadius = 12, distance = 160): boolean => {
      const w = app.world;
      const radius = w.asteroids.findNear(w.ship.position, minRadius, _t);
      if (radius <= 0) return false;
      _v.copy(w.ship.position).sub(_t).normalize().multiplyScalar(radius + distance).add(_t);
      const hull = w.ship.hull;
      const energy = w.ship.energy;
      w.ship.spawn(_v, _t);
      w.ship.hull = hull;
      w.ship.energy = energy;
      w.rig.snap();
      return true;
    },
    /** Arahkan pesawat ke sel energi terdekat yang belum diambil. */
    seekCell: (distance = 200): boolean => {
      const w = app.world;
      const i = w.cells.nearestAhead(w.ship.position, w.ship.forward, 1e9, -1);
      if (i < 0) return false;
      _t.copy(w.cells.positions[i]);
      _v.copy(w.ship.position).sub(_t).normalize().multiplyScalar(distance).add(_t);
      const hull = w.ship.hull;
      w.ship.spawn(_v, _t);
      w.ship.hull = hull;
      w.rig.snap();
      return true;
    },
  };
  (window as unknown as { __VOID__: typeof api }).__VOID__ = api;
}
