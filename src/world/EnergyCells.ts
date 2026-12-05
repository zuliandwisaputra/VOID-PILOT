import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { BLACK_HOLE, CELLS, MISSION, PALETTE } from '../config/constants';
import { Random } from '../core/Random';
import cellGlowFrag from '../shaders/cellGlow.frag';
import cellGlowVert from '../shaders/cellGlow.vert';
import cellFrag from '../shaders/energyCell.frag';
import cellVert from '../shaders/energyCell.vert';

const _m = new Matrix4();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _s = new Vector3();
const _v = new Vector3();
const _axis = new Vector3();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/**
 * Sel energi berisi data: bola plasma cyan bercahaya dengan cincin berputar,
 * tersebar di sepanjang jalur misi (deterministik). Diambil dengan terbang
 * melewatinya → mengisi energi dan menambah data.
 */
export class EnergyCells {
  readonly group = new Group();
  readonly positions: Vector3[] = [];
  readonly values: number[] = [];
  readonly alive: boolean[] = [];
  private readonly core: InstancedMesh;
  private readonly glow: InstancedMesh;
  private readonly ring: InstancedMesh;
  private readonly coreMat: ShaderMaterial;
  private readonly glowMat: ShaderMaterial;
  private readonly ringAxes: Vector3[] = [];
  private time = 0;
  collected = 0;
  dataTB = 0;

  constructor() {
    const n = CELLS.count;
    const color = new Color(PALETTE.engine);
    this.coreMat = new ShaderMaterial({
      vertexShader: cellVert,
      fragmentShader: cellFrag,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: color.clone().multiplyScalar(1.6) },
        uCore: { value: new Color(0.85, 1, 1).multiplyScalar(4) },
      },
    });
    this.core = new InstancedMesh(new IcosahedronGeometry(CELLS.radius, 6), this.coreMat, n);
    this.glowMat = new ShaderMaterial({
      vertexShader: cellGlowVert,
      fragmentShader: cellGlowFrag,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uSize: { value: CELLS.radius * 9 },
        uTime: { value: 0 },
        uColor: { value: color.clone().lerp(new Color(1, 1, 1), 0.15) },
        uIntensity: { value: 2.4 },
      },
    });
    this.glow = new InstancedMesh(new PlaneGeometry(1, 1), this.glowMat, n);
    this.glow.renderOrder = 12;
    const ringMat = new MeshBasicMaterial({ color: color.clone().multiplyScalar(3.2), toneMapped: true });
    this.ring = new InstancedMesh(new TorusGeometry(CELLS.radius * 2.1, 0.08, 6, 64), ringMat, n);
    for (const m of [this.core, this.glow, this.ring]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.group.name = 'energy-cells';
    this.layout();
  }

  /** Penempatan deterministik di sepanjang garis titik awal → KALA. */
  private layout(): void {
    const rs = BLACK_HOLE.rs;
    const start = new Vector3(0, MISSION.startHeightRs * rs, MISSION.startDistanceRs * rs);
    const dir = start.clone().negate().normalize();
    const side = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
    const up = new Vector3().crossVectors(side, dir).normalize();
    const rng = new Random(MISSION.startDistanceRs * 1000 + 17);
    const n = CELLS.count;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const rRs = CELLS.fromRs + (CELLS.toRs - CELLS.fromRs) * f;
      const along = (MISSION.startDistanceRs - rRs) / MISSION.startDistanceRs;
      const p = start.clone().lerp(new Vector3(), along);
      // Offset lateral: cukup jauh untuk butuh manuver, cukup dekat untuk terlihat.
      const ang = rng.range(0, Math.PI * 2);
      const off = rng.range(110, 480);
      p.addScaledVector(side, Math.cos(ang) * off).addScaledVector(up, Math.sin(ang) * off * 0.6);
      this.positions.push(p);
      // Data lebih berharga makin dekat KALA.
      this.values.push(Math.round((CELLS.dataMin + (CELLS.dataMax - CELLS.dataMin) * f * f) / 8) * 8);
      this.alive.push(true);
      this.ringAxes.push(new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize());
    }
  }

  reset(): void {
    for (let i = 0; i < this.alive.length; i++) this.alive[i] = true;
    this.collected = 0;
    this.dataTB = 0;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  /**
   * Cek pengambilan oleh pesawat (sapuan segmen p0→p1). Mengembalikan indeks
   * sel yang diambil frame ini, atau -1.
   */
  pickup(p0: Vector3, p1: Vector3, radius: number): number {
    _v.subVectors(p1, p0);
    const len2 = _v.lengthSq();
    for (let i = 0; i < this.positions.length; i++) {
      if (!this.alive[i]) continue;
      const c = this.positions[i];
      let u = len2 > 1e-9 ? ((c.x - p0.x) * _v.x + (c.y - p0.y) * _v.y + (c.z - p0.z) * _v.z) / len2 : 0;
      u = Math.min(1, Math.max(0, u));
      const dx = p0.x + _v.x * u - c.x;
      const dy = p0.y + _v.y * u - c.y;
      const dz = p0.z + _v.z * u - c.z;
      if (dx * dx + dy * dy + dz * dz < radius * radius) {
        this.alive[i] = false;
        this.collected++;
        this.dataTB += this.values[i];
        return i;
      }
    }
    return -1;
  }

  /** Sel hidup terdekat di depan (dot > minDot) dalam jarak maxDist; -1 jika tidak ada. */
  nearestAhead(pos: Vector3, forward: Vector3, maxDist: number, minDot = 0.2): number {
    let best = -1;
    let bestD = maxDist;
    for (let i = 0; i < this.positions.length; i++) {
      if (!this.alive[i]) continue;
      _v.subVectors(this.positions[i], pos);
      const d = _v.length();
      if (d > bestD || d < 1) continue;
      if (_v.dot(forward) / d < minDot) continue;
      best = i;
      bestD = d;
    }
    return best;
  }

  update(dt: number): void {
    this.time += dt;
    this.coreMat.uniforms.uTime.value = this.time;
    this.glowMat.uniforms.uTime.value = this.time;
    for (let i = 0; i < this.positions.length; i++) {
      if (!this.alive[i]) {
        this.core.setMatrixAt(i, HIDDEN);
        this.glow.setMatrixAt(i, HIDDEN);
        this.ring.setMatrixAt(i, HIDDEN);
        continue;
      }
      const p = this.positions[i];
      const bob = Math.sin(this.time * 1.3 + i) * 0.4;
      _v.copy(p);
      _v.y += bob;
      _s.setScalar(1);
      _q.identity();
      _m.compose(_v, _q, _s);
      this.core.setMatrixAt(i, _m);
      this.glow.setMatrixAt(i, _m);
      // Cincin berputar di sumbu acak + presesi pelan.
      _axis.copy(this.ringAxes[i]);
      _q.setFromAxisAngle(_axis, this.time * 1.7 + i);
      _q2.setFromAxisAngle(UP, this.time * 0.4);
      _q.premultiply(_q2);
      _m.compose(_v, _q, _s);
      this.ring.setMatrixAt(i, _m);
    }
    this.core.instanceMatrix.needsUpdate = true;
    this.glow.instanceMatrix.needsUpdate = true;
    this.ring.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.core, this.glow, this.ring]) {
      m.geometry.dispose();
      (m.material as ShaderMaterial).dispose();
      m.dispose();
    }
  }
}

const UP = new Vector3(0, 1, 0);
