import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { HORIZON, SHIP } from '../config/constants';
import type { BlackHole } from '../world/blackhole/BlackHole';
import type { CameraRig, CameraScript } from '../world/CameraRig';
import type { Ship } from '../world/ship/Ship';
import { timeDilation } from './gravity';

export type HorizonCaption = 'none' | 'noReturn' | 'uplink' | 'uplinkDone';

/** Total putaran spiral (rad) dari awal sinematik sampai horizon. */
const SPIRAL = 0.55;
/** Percepatan jatuh awal (m/s²) sebelum hukum eksponensial mengambil alih. */
const PLUNGE_ACCEL = 220;

/**
 * Radius sudut bayangan black hole dilihat dari jarak r (Rs), diukur dari
 * arah menuju pusat: sin α = (3√3/2)·√(1 − 1/r)/r; di dalam bola foton
 * (r < 1,5) bayangan menutupi lebih dari setengah langit.
 */
function shadowAngle(r: number): number {
  const s = Math.min(1, ((3 * Math.sqrt(3)) / 2) * Math.sqrt(Math.max(0, 1 - 1 / r)) / r);
  const a = Math.asin(s);
  return r >= 1.5 ? a : Math.PI - a;
}

const _m = new Matrix4();
const _v = new Vector3();
const _v2 = new Vector3();
const _target = new Vector3();
const _q = new Quaternion();

/**
 * Fase 3 puncak: sinematik terjun ke event horizon (± 15 detik).
 *
 * Fisika yang dipinjam: bagi pengamat jauh, benda yang jatuh ke black hole
 * mendekati horizon secara eksponensial (r − Rs ∝ e^(−t/τ)), melambat,
 * memerah, lalu "membeku". Jadi:
 * - pesawat diambil alih skrip & jatuh berspiral ke 1 Rs;
 * - dilatasi waktu (jam misi, partikel, nada audio) mengikuti jarak itu
 *   sampai hampir nol;
 * - redshift, chromatic aberration, dan guncangan naik;
 * - tiga shot kamera: jatuh menjauh (dolly-zoom), samping dekat saat waktu
 *   membeku, lalu "cahaya terakhir" — jendela langit yang mengecil di belakang
 *   pesawat — sebelum layar memutih dari tengah.
 */
export class HorizonSequence implements CameraScript {
  active = false;
  /** Waktu nyata sejak sinematik mulai (detik). */
  time = 0;
  readonly cockpit = false;
  shot = 0;
  // ── Keluaran untuk efek, HUD & audio ───────────────────────────────────
  distanceRs = 0;
  dilation = 1;
  redshift = 0;
  ca = 0;
  whiteout = 0;
  rumble = 0;
  /** 0..1 kemajuan pengiriman data. */
  uplink = 0;
  /** 0..1 bilah sinema atas-bawah. */
  letterbox = 0;
  caption: HorizonCaption = 'none';

  /** Jarak ke horizon (Rs, r − 1) saat ini & awal. */
  private d = 1;
  private d0 = 1;
  private speed: number = SHIP.cruiseSpeed;
  private roll = 0;
  private readonly out0 = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);
  /** Arah keluar (KALA → pesawat), atas, & samping saat ini. */
  private readonly O = new Vector3();
  private readonly U = new Vector3();
  private readonly L = new Vector3();
  private readonly pos = new Vector3();
  private readonly prevPos = new Vector3();
  private readonly vel = new Vector3();
  private readonly fwd = new Vector3();
  private readonly up = new Vector3();

  constructor(
    private readonly ship: Ship,
    private readonly blackHole: BlackHole,
    private readonly rig: CameraRig,
  ) {}

  start(): void {
    const ship = this.ship;
    const rs = this.blackHole.rs;
    this.out0.copy(ship.position).sub(this.blackHole.position);
    const r = this.out0.length() / rs;
    this.out0.normalize();
    this.d0 = this.d = Math.max(0.05, r - 1);
    this.speed = Math.max(SHIP.cruiseSpeed, ship.velocity.length());
    this.blackHole.diskNormal(this.axis);
    if (Math.abs(this.axis.dot(this.out0)) > 0.98) this.axis.set(1, 0, 0);
    this.fwd.copy(ship.forward);
    this.prevPos.copy(ship.position);
    this.vel.copy(ship.velocity);
    this.roll = 0;
    this.time = 0;
    this.shot = 0;
    this.whiteout = 0;
    this.uplink = 0;
    this.letterbox = 0;
    this.caption = 'none';
    this.active = true;
    ship.controllable = false;
    this.computeFrame();
    this.rig.setScript(this, true);
  }

  /** Hentikan (restart/keluar): kamera kembali ke mode biasa. */
  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.rig.setScript(null, false);
  }

  get done(): boolean {
    return this.active && this.time >= HORIZON.end;
  }

  /** Lewati ke saat layar mulai memutih (Spasi/Enter). */
  skip(): void {
    if (this.time >= HORIZON.whiteStart) return;
    const jump = HORIZON.whiteStart - this.time;
    this.time = HORIZON.whiteStart;
    this.d = Math.max(1e-4, this.d * Math.exp(-jump / HORIZON.tau));
    this.uplink = 1;
    this.computeFrame();
    this.pos.copy(this.O).multiplyScalar((1 + this.d) * this.blackHole.rs).add(this.blackHole.position);
    this.prevPos.copy(this.pos);
    this.ship.setPose(this.pos, this.fwd, this.up, this.vel.set(0, 0, 0));
    this.shot = 2;
    this.rig.cut();
  }

  /** Gerakkan pesawat & hitung semua keluaran. `dt` = detik nyata. */
  update(dt: number): void {
    if (!this.active || dt <= 0) return;
    this.time += dt;
    const T = this.time;
    const rs = this.blackHole.rs;

    // ── Lintasan: dipercepat dari kecepatan awal, dibatasi hukum eksponensial ─
    this.speed += PLUNGE_ACCEL * dt;
    const rate = Math.min(this.d / HORIZON.tau, this.speed / rs);
    this.d = Math.max(1e-5, this.d - rate * dt);
    this.computeFrame();
    this.pos.copy(this.O).multiplyScalar((1 + this.d) * rs).add(this.blackHole.position);
    this.vel.copy(this.pos).sub(this.prevPos).divideScalar(dt);
    this.prevPos.copy(this.pos);
    if (this.vel.lengthSq() > 1e-4) {
      _v.copy(this.vel).normalize();
      this.fwd.lerp(_v, 1 - Math.exp(-3 * dt)).normalize();
    }
    // Berguling pelan: kendali sudah hilang.
    this.roll += dt * 0.32 * (1 - this.whiteout);
    this.up.copy(this.U).addScaledVector(this.fwd, -this.U.dot(this.fwd)).normalize();
    _q.setFromAxisAngle(this.fwd, this.roll + Math.sin(T * 0.9) * 0.08);
    this.up.applyQuaternion(_q);
    this.ship.setPose(this.pos, this.fwd, this.up, this.vel);
    // Mesin menyala penuh melawan tarikan, lalu meredup.
    const fight = Math.exp(-T / 4);
    this.ship.thrust = 0.55 + 0.45 * fight;
    this.ship.boost = 0.75 * fight;

    this.distanceRs = 1 + this.d;
    this.dilation = timeDilation(this.distanceRs);

    // ── Shot kamera ────────────────────────────────────────────────────────
    if (T >= HORIZON.shotC && this.shot < 2) {
      this.shot = 2;
      this.rig.cut();
    } else if (T >= HORIZON.shotB && this.shot < 1) {
      this.shot = 1;
      this.rig.cut();
    }

    // ── Efek layar, HUD & audio ────────────────────────────────────────────
    const s = MathUtils.smoothstep;
    this.letterbox = s(T, 0, 0.9);
    this.whiteout = Math.pow(s(T, HORIZON.whiteStart, HORIZON.whiteFull), 1.4);
    this.redshift = this.shot === 0 ? MathUtils.lerp(0.4, 0.78, s(T, 0, HORIZON.shotB)) : MathUtils.lerp(0.82, 1, s(T, HORIZON.shotB, HORIZON.whiteStart));
    this.ca = 0.55 + 0.45 * s(T, 0, HORIZON.shotC);
    this.rumble = this.shot === 0 ? 1.1 - 0.5 * s(T, 0, HORIZON.shotB) : this.shot === 1 ? 0.35 : 0.3 + this.whiteout * 1.2;
    this.uplink = Math.max(this.uplink, s(T, 0.8, 9.4));
    this.caption = T < 0.3 ? 'none' : T < 2.6 ? 'noReturn' : this.uplink < 1 ? 'uplink' : T < HORIZON.whiteStart + 0.6 ? 'uplinkDone' : 'none';
  }

  /** Basis lokal di posisi spiral saat ini (O keluar, U atas, L samping). */
  private computeFrame(): void {
    const phi = SPIRAL * (1 - this.d / this.d0);
    this.O.copy(this.out0).applyAxisAngle(this.axis, phi).normalize();
    this.U.copy(this.axis).addScaledVector(this.O, -this.axis.dot(this.O)).normalize();
    this.L.crossVectors(this.O, this.U).normalize();
  }

  /** CameraScript: pose kamera tiap shot. */
  pose(_dt: number, pos: Vector3, quat: Quaternion): number {
    const S = this.ship.position;
    const T = this.time;
    const { O, U, L } = this;
    const dm = this.d * this.blackHole.rs;
    let fov: number;
    if (this.shot === 0) {
      // A — "Jatuh": kamera tertinggal & berayun ke samping sehingga pesawat
      // selalu tepat di tepi bayangan, dengan photon ring & piringan yang
      // terlipat di belakangnya. FOV menyempit (dolly-zoom) → lensing membesar.
      const gap = 24 + 26 * Math.pow(T, 1.3);
      const edge = MathUtils.clamp(shadowAngle(this.distanceRs) - 0.2, 0.3, 2.6);
      const beta = MathUtils.lerp(0.15, edge, MathUtils.smoothstep(T, 0, 1.8));
      pos
        .copy(S)
        .addScaledVector(O, gap * Math.cos(beta))
        .addScaledVector(L, gap * Math.sin(beta))
        .addScaledVector(U, 4 + gap * 0.05);
      _target.copy(S);
      fov = MathUtils.lerp(60, 42, MathUtils.smoothstep(T, 0, HORIZON.shotB));
    } else if (this.shot === 1) {
      // B — "Waktu membeku": dekat dari samping, tetap di tepi bayangan
      // (yang kini menutupi lebih dari setengah langit), kamera mengorbit pelan.
      const k = (T - HORIZON.shotB) / (HORIZON.shotC - HORIZON.shotB);
      const beta = MathUtils.clamp(shadowAngle(this.distanceRs) - 0.16 - 0.12 * k, 0.3, 2.8);
      const radial = Math.max(30 * Math.cos(beta), -0.4 * dm);
      pos
        .copy(S)
        .addScaledVector(O, radial)
        .addScaledVector(L, 30 * Math.sin(beta))
        .addScaledVector(U, 6 - k * 2);
      _target.copy(S);
      fov = 40;
    } else {
      // C — "Cahaya terakhir": dari depan pesawat menoleh ke luar; seluruh
      // langit terlipat menjadi lingkaran cahaya yang mengecil di belakangnya.
      // FOV lebar supaya tepi jendela cahaya (radius ± 30° → 15°) terlihat mengecil.
      const k = MathUtils.smoothstep(T, HORIZON.shotC, HORIZON.whiteFull);
      pos.copy(S).addScaledVector(L, 8).addScaledVector(U, 3).addScaledVector(O, -Math.min(14, 0.45 * dm));
      _target.copy(S).addScaledVector(O, 120);
      fov = MathUtils.lerp(84, 78, k);
    }
    _v2.copy(U);
    _m.lookAt(pos, _target, _v2);
    quat.setFromRotationMatrix(_m);
    return fov;
  }
}
