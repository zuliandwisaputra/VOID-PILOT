import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { BENCH } from '../config/constants';
import { horizonProximity, shadowAngle, timeDilation } from '../gameplay/gravity';
import type { BlackHole } from '../world/blackhole/BlackHole';
import type { CameraScript } from '../world/CameraRig';

/** Durasi satu segmen (detik jalur). */
export const SEGMENT_SECONDS = BENCH.durationSeconds / BENCH.segments;

/**
 * Pergantian shot kamera (detik jalur). Segmen 1: kejar, papasan, orbit.
 * Segmen 2: menuju KALA, sapuan lebar, samping. Segmen 3: jatuh, membeku,
 * cahaya terakhir.
 */
const SHOT_STARTS = [0, 11, 21, 30, 41, 51, 60, 70, 80] as const;

/** Segmen 3: jarak awal ke horizon (r − 1, Rs) & konstanta waktu jatuh. */
const FALL_D0 = 3.2;
const FALL_TAU = 5;
/** Ledakan debris terbakar di segmen 3 (detik jalur sejak awal segmen). */
const BURST_START = 0.5;
const BURST_EVERY = 0.4;
const BURST_END = 27;

const EPS = 0.04;
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();

function seg(t: number): number {
  return Math.min(BENCH.segments - 1, Math.max(0, Math.floor(t / SEGMENT_SECONDS)));
}

/**
 * Jalur tetap VOID BENCH (90 detik, 3 segmen). Semua keluaran adalah fungsi
 * murni dari waktu jalur `t` — posisi & arah pesawat, pose kamera, dan
 * intensitas efek — sehingga setiap run identik di perangkat mana pun,
 * berapa pun FPS-nya.
 *
 * 1. Sabuk asteroid padat (ρ ≈ 50 Rs): pesawat meliuk menghindari batu.
 * 2. Mendekati KALA (21 → 7 Rs): black hole memenuhi layar, lensing penuh.
 * 3. Event horizon (4,2 → 1,01 Rs): jatuh berspiral, redshift, chromatic
 *    aberration, debris terbakar, dan layar memutih di akhir.
 */
export class BenchPath implements CameraScript {
  readonly cockpit = false;
  /** Waktu jalur saat ini (detik, 0..90). */
  t = 0;
  segment = 0;
  shot = 0;

  // ── Pose pesawat ──────────────────────────────────────────────────────
  readonly shipPos = new Vector3();
  readonly shipFwd = new Vector3(0, 0, -1);
  readonly shipUp = new Vector3(0, 1, 0);
  readonly shipVel = new Vector3();
  thrust = 0.7;
  boost = 0;

  // ── Kamera ────────────────────────────────────────────────────────────
  readonly camPos = new Vector3();
  readonly camQuat = new Quaternion();
  fov = 60;

  // ── Efek ──────────────────────────────────────────────────────────────
  distanceRs = 50;
  dilation = 1;
  proximity = 0;
  redshift = 0;
  ca = 0;
  rumble = 0;
  whiteout = 0;

  // ── Basis dunia (dari KALA) ───────────────────────────────────────────
  private readonly center = new Vector3();
  private rs = 1000;
  /** Normal piringan (atas) & dua sumbu di bidang piringan. */
  private readonly N = new Vector3(0, 1, 0);
  private readonly E1 = new Vector3(0, 0, 1);
  private readonly E2 = new Vector3(1, 0, 0);
  /** Segmen 3: arah awal keluar dari KALA. */
  private readonly out0 = new Vector3();
  // Basis lokal segmen 3 (O keluar, U atas, L samping).
  private readonly O = new Vector3();
  private readonly U = new Vector3();
  private readonly L = new Vector3();
  private readonly target = new Vector3();
  private readonly camUp = new Vector3();
  private readonly ref = new Vector3();
  private readonly refFwd = new Vector3();
  private readonly toKala = new Vector3();
  private readonly side = new Vector3();

  constructor(private readonly blackHole: BlackHole) {}

  /** Ambil posisi & orientasi KALA saat ini (panggil sebelum run). */
  prepare(): void {
    const bh = this.blackHole;
    this.center.copy(bh.position);
    this.rs = bh.rs;
    bh.diskNormal(this.N).normalize();
    this.E1.set(0, 0, 1).addScaledVector(this.N, -this.N.z);
    if (this.E1.lengthSq() < 1e-6) this.E1.set(1, 0, 0).addScaledVector(this.N, -this.N.x);
    this.E1.normalize();
    this.E2.crossVectors(this.N, this.E1).normalize();
    // Segmen 3 dimulai 17° di atas bidang piringan.
    const th = 3.6;
    const el = 0.3;
    this.out0
      .copy(this.E1)
      .multiplyScalar(Math.cos(th) * Math.cos(el))
      .addScaledVector(this.E2, Math.sin(th) * Math.cos(el))
      .addScaledVector(this.N, Math.sin(el))
      .normalize();
    this.evaluate(0);
  }

  /** Waktu awal shot (untuk mendeteksi pergantian shot). */
  static shotAt(t: number): number {
    let s = 0;
    for (let i = 0; i < SHOT_STARTS.length; i++) if (t >= SHOT_STARTS[i]) s = i;
    return s;
  }

  /** Hitung semua keluaran di waktu jalur `t`. */
  evaluate(t: number): void {
    this.t = MathUtils.clamp(t, 0, BENCH.durationSeconds);
    t = this.t;
    this.segment = seg(t);
    this.shot = BenchPath.shotAt(t);

    // Kecepatan & arah dari turunan numerik (di dalam segmen yang sama).
    const s0 = this.segment * SEGMENT_SECONDS;
    const s1 = s0 + SEGMENT_SECONDS - 1e-4;
    const ta = Math.max(s0, t - EPS);
    const tb = Math.min(s1, t + EPS);
    this.position(ta, _a);
    this.position(tb, _b);
    // Terakhir di `t`: basis O/U/L segmen 3 sesuai waktu sekarang.
    this.position(t, this.shipPos);
    this.shipVel.copy(_b).sub(_a).divideScalar(Math.max(1e-4, tb - ta));

    if (this.segment < 2) {
      this.shipFwd.copy(this.shipVel).normalize();
      // Berguling ke arah belokan (percepatan samping).
      _c.copy(_a).add(_b).addScaledVector(this.shipPos, -2).divideScalar(EPS * EPS);
      this.shipUp.copy(this.N).addScaledVector(this.shipFwd, -this.N.dot(this.shipFwd)).normalize();
      _d.crossVectors(this.shipFwd, this.shipUp);
      const bank = Math.atan(_c.dot(_d) / 24);
      _q.setFromAxisAngle(this.shipFwd, MathUtils.clamp(bank, -0.9, 0.9));
      this.shipUp.applyQuaternion(_q);
    } else {
      const k = this.fallK(t);
      // Hidung miring ke dalam spiral; berguling pelan yang ikut membeku.
      _c.crossVectors(this.N, this.O).normalize();
      this.shipFwd.copy(_c).lerp(_d.copy(this.O).negate(), 0.35 + 0.25 * k).normalize();
      this.shipUp.copy(this.U).addScaledVector(this.shipFwd, -this.U.dot(this.shipFwd)).normalize();
      const tau = t - 2 * SEGMENT_SECONDS;
      _q.setFromAxisAngle(this.shipFwd, 1.6 * (1 - Math.exp(-tau / 9)) + Math.sin(tau * 0.9) * 0.08 * this.dilation);
      this.shipUp.applyQuaternion(_q);
    }

    this.distanceRs = this.shipPos.distanceTo(this.center) / this.rs;
    this.dilation = timeDilation(this.distanceRs);
    this.proximity = horizonProximity(this.distanceRs);
    this.effects(t);
    this.cameraPose(t);
  }

  /** Posisi pesawat di waktu `t` (fungsi murni, juga mengisi basis O/U/L di segmen 3). */
  position(t: number, out: Vector3): Vector3 {
    const rs = this.rs;
    const s = seg(t);
    if (s === 0) {
      const u = t;
      const rho = 50 - 0.11 * u;
      const th = 0.25 + 0.0052 * u;
      const hgt = 0.7 + 0.18 * Math.sin(0.23 * u);
      // Meliuk: geser ke samping (radial) & naik-turun.
      const weave = 45 * Math.sin(0.41 * u) + 18 * Math.sin(0.97 * u + 0.6);
      const bob = 22 * Math.sin(0.53 * u + 1.1);
      return this.polar(rho * rs + weave, th, hgt * rs + bob, out);
    }
    if (s === 1) {
      const tau = t - SEGMENT_SECONDS;
      const u = tau / SEGMENT_SECONDS;
      const rho = 21 - 13.8 * (0.62 * u + 0.38 * u * u);
      const th = 1.9 + 0.32 * u;
      const hgt = 2.2 - 1.1 * u;
      const weave = 14 * Math.sin(0.6 * tau);
      return this.polar(rho * rs + weave, th, hgt * rs, out);
    }
    const tau = t - 2 * SEGMENT_SECONDS;
    const d = FALL_D0 * Math.exp(-tau / FALL_TAU);
    const phi = 1.25 * (1 - d / FALL_D0) + 0.012 * tau;
    this.O.copy(this.out0).applyAxisAngle(this.N, phi).normalize();
    this.U.copy(this.N).addScaledVector(this.O, -this.N.dot(this.O)).normalize();
    this.L.crossVectors(this.O, this.U).normalize();
    return out.copy(this.O).multiplyScalar((1 + d) * rs).add(this.center);
  }

  /** Jalur pesawat tanpa liukan (acuan kamera segmen 1). */
  private reference(t: number, out: Vector3): Vector3 {
    const u = t;
    const rho = 50 - 0.11 * u;
    const th = 0.25 + 0.0052 * u;
    const hgt = 0.7 + 0.18 * Math.sin(0.23 * u);
    // Kamera ikut 88% liukan supaya pesawat bergoyang di dalam bingkai.
    const weave = 0.88 * (45 * Math.sin(0.41 * u) + 18 * Math.sin(0.97 * u + 0.6));
    const bob = 0.88 * 22 * Math.sin(0.53 * u + 1.1);
    return this.polar(rho * this.rs + weave, th, hgt * this.rs + bob, out);
  }

  private polar(rhoM: number, theta: number, hM: number, out: Vector3): Vector3 {
    return out
      .copy(this.E1)
      .multiplyScalar(Math.cos(theta) * rhoM)
      .addScaledVector(this.E2, Math.sin(theta) * rhoM)
      .addScaledVector(this.N, hM)
      .add(this.center);
  }

  /** 0..1 kemajuan jatuh segmen 3. */
  private fallK(t: number): number {
    const tau = t - 2 * SEGMENT_SECONDS;
    return 1 - Math.exp(-tau / FALL_TAU);
  }

  private effects(t: number): void {
    const s = MathUtils.smoothstep;
    if (this.segment === 0) {
      const u = t;
      this.thrust = 0.72 + 0.1 * Math.sin(0.7 * u);
      this.boost = 0.2 + 0.45 * Math.max(0, Math.sin(0.31 * u - 0.8));
      this.redshift = 0;
      this.ca = 0;
      this.rumble = 0.08;
      this.whiteout = 0;
    } else if (this.segment === 1) {
      const u = (t - SEGMENT_SECONDS) / SEGMENT_SECONDS;
      this.thrust = 0.9;
      this.boost = 0.5 + 0.4 * u;
      this.redshift = s(this.proximity, 0.3, 1) * 0.75;
      this.ca = Math.pow(this.proximity, 1.6) * 0.85;
      this.rumble = 0.18 + 0.4 * u;
      this.whiteout = 0;
    } else {
      const tau = t - 2 * SEGMENT_SECONDS;
      const fight = Math.exp(-tau / 4);
      this.thrust = 0.55 + 0.45 * fight;
      this.boost = 0.75 * fight;
      this.whiteout = Math.pow(s(tau, 27, 29.7), 1.4);
      this.redshift = MathUtils.lerp(0.3, 1, s(tau, 0, 24));
      this.ca = 0.55 + 0.45 * s(tau, 0, 22);
      this.rumble = tau < 10 ? 1.0 - 0.5 * s(tau, 0, 10) : 0.35 + this.whiteout * 1.1;
    }
  }

  // ── Kamera ──────────────────────────────────────────────────────────────
  private cameraPose(t: number): void {
    const S = this.shipPos;
    const pos = this.camPos;
    const up = this.camUp.copy(this.N);
    const tgt = this.target;
    let fov = 60;
    const shot = this.shot;
    // Arah ke KALA dari pesawat.
    this.toKala.copy(this.center).sub(S).normalize();

    if (shot <= 2) {
      // Acuan halus (tanpa sebagian liukan) & arahnya.
      this.reference(Math.max(0, t - EPS), _a);
      this.reference(Math.min(SEGMENT_SECONDS - 1e-4, t + EPS), _b);
      this.refFwd.copy(_b).sub(_a).normalize();
      const R = this.reference(t, this.ref);
      // Arah horizontal keluar dari KALA.
      const out = this.side.copy(R).sub(this.center).addScaledVector(this.N, -this.N.dot(_c.copy(R).sub(this.center))).normalize();
      if (shot === 0) {
        // Kejar: di belakang-atas, sedikit ke sisi KALA supaya KALA ikut di bingkai.
        pos.copy(R).addScaledVector(this.refFwd, -34).addScaledVector(this.N, 8.5).addScaledVector(out, -3);
        tgt.copy(R).addScaledVector(this.refFwd, 70).addScaledVector(out, -8).addScaledVector(this.N, 2);
        fov = 60;
      } else if (shot === 1) {
        // Papasan: kamera melaju 90% kecepatan pesawat, pesawat menyalip dari belakang.
        const tc = 16 + (t - 16) * 0.9;
        this.reference(tc, pos).addScaledVector(out, 26).addScaledVector(this.N, -5);
        tgt.copy(S);
        fov = 52;
      } else {
        // Orbit: kamera berputar dari belakang ke samping-depan, KALA di latar.
        const beta = -0.5 + 0.21 * (t - 21);
        pos
          .copy(R)
          .addScaledVector(this.refFwd, -30 * Math.cos(beta))
          .addScaledVector(out, 30 * Math.sin(beta))
          .addScaledVector(this.N, 6);
        tgt.copy(R).addScaledVector(out, -8);
        fov = 50;
      }
    } else if (shot <= 5) {
      const tau = t - SEGMENT_SECONDS;
      const side = this.side.crossVectors(this.N, this.toKala).normalize();
      if (shot === 3) {
        // Di belakang pesawat menatap KALA; FOV menyempit (dolly-zoom).
        pos.copy(S).addScaledVector(this.toKala, -44).addScaledVector(this.N, 9).addScaledVector(side, 6);
        tgt.copy(S).addScaledVector(this.toKala, 400).addScaledVector(this.N, 12);
        fov = MathUtils.lerp(56, 44, MathUtils.smoothstep(tau, 0, 11));
      } else if (shot === 4) {
        // Sapuan lebar: kamera bebas mengitari KALA, piringan & cincin Einstein penuh.
        const k = (tau - 11) / 10;
        const rho = MathUtils.lerp(16, 11.5, k) * this.rs;
        const th = 1.9 + 0.32 * (tau / SEGMENT_SECONDS) - 0.55 + 0.25 * k;
        this.polar(rho, th, MathUtils.lerp(3.3, 2.0, k) * this.rs, pos);
        tgt.copy(this.center).addScaledVector(this.N, -0.15 * this.rs);
        fov = 58;
      } else {
        // Samping dekat: pesawat kecil di depan black hole raksasa.
        pos.copy(S).addScaledVector(side, 16).addScaledVector(this.toKala, -26).addScaledVector(this.N, 4);
        tgt.copy(S).addScaledVector(this.toKala, 30);
        fov = 46;
      }
    } else {
      const tau = t - 2 * SEGMENT_SECONDS;
      const { O, U, L } = this;
      const dm = (this.distanceRs - 1) * this.rs;
      up.copy(U);
      if (shot === 6) {
        // Jatuh: kamera tertinggal di tepi bayangan, FOV menyempit.
        const gap = 24 + 2.2 * tau;
        const edge = MathUtils.clamp(shadowAngle(this.distanceRs) - 0.2, 0.3, 2.6);
        const beta = MathUtils.lerp(0.15, edge, MathUtils.smoothstep(tau, 0, 1.8));
        pos
          .copy(S)
          .addScaledVector(O, gap * Math.cos(beta))
          .addScaledVector(L, gap * Math.sin(beta))
          .addScaledVector(U, 4 + gap * 0.05);
        tgt.copy(S);
        fov = MathUtils.lerp(60, 44, MathUtils.smoothstep(tau, 0, 10));
      } else if (shot === 7) {
        // Waktu membeku: samping dekat, tetap di tepi bayangan.
        const k = (tau - 10) / 10;
        const beta = MathUtils.clamp(shadowAngle(this.distanceRs) - 0.16 - 0.12 * k, 0.3, 2.8);
        const radial = Math.max(30 * Math.cos(beta), -0.4 * dm);
        pos.copy(S).addScaledVector(O, radial).addScaledVector(L, 30 * Math.sin(beta)).addScaledVector(U, 6 - k * 2);
        tgt.copy(S);
        fov = 40;
      } else {
        // Cahaya terakhir: menoleh ke luar, langit terlipat jadi jendela yang mengecil.
        const k = MathUtils.smoothstep(tau, 20, 29);
        pos.copy(S).addScaledVector(L, 8).addScaledVector(U, 3).addScaledVector(O, -Math.min(14, 0.45 * dm));
        tgt.copy(S).addScaledVector(O, 120);
        fov = MathUtils.lerp(84, 78, k);
      }
    }
    _m.lookAt(pos, tgt, up);
    this.camQuat.setFromRotationMatrix(_m);
    this.fov = fov;
  }

  /** CameraScript: pose sudah dihitung di `evaluate`. */
  pose(_dt: number, pos: Vector3, quat: Quaternion): number {
    pos.copy(this.camPos);
    quat.copy(this.camQuat);
    return this.fov;
  }

  /**
   * Jadwal debris terbakar segmen 3: indeks ledakan terakhir yang sudah
   * lewat di waktu `t` (−1 jika belum ada). Dipicu berdasarkan waktu jalur,
   * bukan frame, supaya jumlahnya sama di setiap run.
   */
  static burstIndex(t: number): number {
    const tau = t - 2 * SEGMENT_SECONDS;
    if (tau < BURST_START) return -1;
    return Math.floor((Math.min(tau, BURST_END) - BURST_START) / BURST_EVERY);
  }

  /** Arah keluar (KALA → pesawat) di segmen 3, untuk arah percikan debris. */
  get outward(): Vector3 {
    return this.O;
  }
}
