import {
  Color,
  DynamicDrawUsage,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Camera,
  type Texture,
} from 'three';
import { ASTEROIDS, PALETTE } from '../../config/constants';
import { ASTEROID_FAR_SHARE, type GraphicsPreset } from '../../config/presets';
import { Random } from '../../core/Random';
import albedoChunk from '../../shaders/chunks/asteroidAlbedo.glsl';
import emissiveChunk from '../../shaders/chunks/asteroidEmissive.glsl';
import fragPars from '../../shaders/chunks/asteroidFragmentPars.glsl';
import normalChunk from '../../shaders/chunks/asteroidNormal.glsl';
import vertexChunk from '../../shaders/chunks/asteroidVertex.glsl';
import vertexPars from '../../shaders/chunks/asteroidVertexPars.glsl';
import { ASTEROID_VARIANTS, buildAsteroidShapes, type AsteroidShape } from './AsteroidGeometry';
import { beltZone, orbitSpeed, type BeltZone } from './belt';

const _frustum = new Frustum();
const _vp = new Matrix4();
const _sphere = new Sphere();
const _zone: BeltZone = { density: 0, size: 1, spin: 1, heat: 0 };

/** Hasil tabrakan dengan asteroid. */
export interface AsteroidHit {
  layer: number;
  index: number;
  /** Pusat & radius asteroid (dunia). */
  center: Vector3;
  radius: number;
  /** Kecepatan asteroid (orbit debris). */
  velocity: Vector3;
}

/**
 * Satu lapisan asteroid: pola acak deterministik di dalam kotak berukuran L
 * yang "membungkus" (toroidal) di sekitar pesawat. Posisi dunia sebuah
 * asteroid tetap selama ia di dalam kotak; saat keluar di satu sisi, ia
 * muncul lagi di sisi lain (di luar jarak pandang). Keberadaannya diatur peta
 * sabuk (`beltZone`), jadi dunia terasa tak terbatas tapi tetap konsisten.
 */
class FieldLayer {
  readonly n: number;
  readonly box: number;
  readonly fadeStart: number;
  readonly fadeEnd: number;
  readonly base: Float32Array;
  readonly radius: Float32Array;
  readonly variant: Uint8Array;
  readonly threshold: Float32Array;
  readonly quat: Float32Array;
  readonly axis: Float32Array;
  readonly spinRate: Float32Array;
  readonly tint: Float32Array;
  // Cache zona (diperbarui bergilir & saat asteroid membungkus).
  readonly presence: Float32Array;
  readonly zoneSize: Float32Array;
  readonly zoneSpin: Float32Array;
  readonly heat: Float32Array;
  readonly wrapKey: Int32Array;
  readonly alive: Uint8Array;
  // Hasil frame ini.
  readonly world: Float32Array;
  readonly effRadius: Float32Array;
  /** Indeks asteroid dekat pesawat (kandidat tabrakan). */
  readonly near: Int32Array;
  nearCount = 0;
  private cursor = 0;

  constructor(
    count: number,
    density: number,
    readonly minR: number,
    readonly maxR: number,
    pareto: number,
    maxBox: number,
    seed: number,
    readonly spinBase: number,
    readonly nearRadius: number,
  ) {
    let box = Math.cbrt(count / density);
    if (box > maxBox) {
      box = maxBox;
      count = Math.max(1, Math.floor(density * box * box * box));
    }
    this.n = count;
    this.box = box;
    this.fadeEnd = box * 0.49;
    this.fadeStart = box * 0.4;
    this.base = new Float32Array(count * 3);
    this.radius = new Float32Array(count);
    this.variant = new Uint8Array(count);
    this.threshold = new Float32Array(count);
    this.quat = new Float32Array(count * 4);
    this.axis = new Float32Array(count * 3);
    this.spinRate = new Float32Array(count);
    this.tint = new Float32Array(count * 3);
    this.presence = new Float32Array(count);
    this.zoneSize = new Float32Array(count);
    this.zoneSpin = new Float32Array(count);
    this.heat = new Float32Array(count);
    this.wrapKey = new Int32Array(count).fill(0x7fffffff);
    this.alive = new Uint8Array(count).fill(1);
    this.world = new Float32Array(count * 3);
    this.effRadius = new Float32Array(count);
    this.near = new Int32Array(count);

    const rng = new Random(seed);
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      this.base[i * 3] = rng.next() * box;
      this.base[i * 3 + 1] = rng.next() * box;
      this.base[i * 3 + 2] = rng.next() * box;
      // Pareto terpotong: banyak batu kecil, sedikit raksasa.
      const u = rng.next();
      const r = minR * Math.pow(1 - u * (1 - Math.pow(minR / maxR, pareto - 1)), -1 / (pareto - 1));
      this.radius[i] = r;
      this.variant[i] = Math.floor(rng.next() * ASTEROID_VARIANTS);
      this.threshold[i] = rng.next();
      // Orientasi awal acak seragam (Shoemake).
      const u1 = rng.next();
      const u2 = rng.next() * Math.PI * 2;
      const u3 = rng.next() * Math.PI * 2;
      const a = Math.sqrt(1 - u1);
      const b = Math.sqrt(u1);
      this.quat.set([a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)], i * 4);
      const z = rng.range(-1, 1);
      const t = rng.range(0, Math.PI * 2);
      const s = Math.sqrt(1 - z * z);
      this.axis.set([s * Math.cos(t), z, s * Math.sin(t)], i * 3);
      // Batu kecil berputar lebih cepat.
      this.spinRate[i] = spinBase * rng.range(0.35, 1.6) * Math.sqrt(minR / r) * (rng.next() < 0.5 ? -1 : 1);
      // Warna: abu-coklat, karbon gelap, besi kemerahan, silikat terang, sedikit kebiruan.
      const k = rng.next();
      if (k < 0.48) tint.setRGB(1.0, 0.95, 0.9);
      else if (k < 0.68) tint.setRGB(0.62, 0.6, 0.58);
      else if (k < 0.84) tint.setRGB(1.18, 0.86, 0.66);
      else if (k < 0.95) tint.setRGB(1.3, 1.24, 1.15);
      else tint.setRGB(0.86, 0.97, 1.18);
      tint.multiplyScalar(rng.range(0.82, 1.16));
      this.tint.set([tint.r, tint.g, tint.b], i * 3);
    }
  }

  /** Hitung ulang zona sabuk untuk asteroid i di posisi dunianya sekarang. */
  refreshZone(i: number, x: number, y: number, z: number): void {
    beltZone(x, y, z, _zone);
    const th = this.threshold[i];
    const p = Math.min(1, Math.max(0, (_zone.density - th) / 0.12));
    this.presence[i] = p * p * (3 - 2 * p);
    this.zoneSize[i] = _zone.size;
    this.zoneSpin[i] = _zone.spin;
    this.heat[i] = _zone.heat;
  }

  /** Paksa semua zona dihitung ulang pada frame berikutnya (setelah teleport/reset). */
  invalidate(): void {
    this.wrapKey.fill(0x7fffffff);
  }

  /** Irisan bergilir frame ini: zona diperbarui perlahan (drift orbit menggeser asteroid). */
  sliceStart = 0;
  sliceCount = 0;
  advanceSlice(count: number): void {
    this.sliceStart = this.cursor;
    this.sliceCount = Math.min(count, this.n);
    this.cursor = (this.cursor + count) % this.n;
  }
}

/** Satu InstancedMesh (varian × LOD) beserta atribut per-instance. */
interface Batch {
  mesh: InstancedMesh;
  matrices: Float32Array;
  colors: Float32Array;
  heat: Float32Array;
  heatAttr: InstancedBufferAttribute;
  capacity: number;
  count: number;
}

/**
 * Sabuk asteroid KALA: 5 varian bentuk × 2 LOD, dirender dengan InstancedMesh.
 * Dua lapisan (dekat: rintangan utama; jauh: batu raksasa pemandangan).
 * CPU melakukan frustum culling, pemilihan LOD, rotasi, dan menyediakan
 * kandidat tabrakan; GPU hanya menggambar instance yang terlihat.
 */
export class AsteroidField {
  readonly group = new Group();
  private shapes: AsteroidShape[] = [];
  private materials: MeshStandardMaterial[] = [];
  private batches: Batch[] = [];
  private layers: FieldLayer[] = [];
  /** Pergeseran orbit kumulatif (meter) — semua asteroid ikut bergerak. */
  readonly drift = new Vector3();
  /** Kecepatan orbit di sekitar pesawat (m/s). */
  readonly orbitVelocity = new Vector3();
  private time = 0;
  private lodBias = 60;
  private presetKey = '';
  /** Jumlah instance yang digambar frame ini (statistik/benchmark). */
  drawn = 0;
  private readonly hit: AsteroidHit = { layer: 0, index: 0, center: new Vector3(), radius: 0, velocity: new Vector3() };
  private readonly shared = {
    uRockAlbedo: { value: null as Texture | null },
    uRockNormal: { value: null as Texture | null },
    uRockScale: { value: 0.42 },
    uRockDetail: { value: 9 },
    uHeatColor: { value: new Color(PALETTE.diskMain).lerp(new Color(PALETTE.diskEdge), 0.35).multiplyScalar(2.2) },
  };

  constructor() {
    this.group.name = 'asteroid-field';
  }

  /** Bangun geometri varian (sekali) dan material (butuh tekstur batu). */
  init(albedo: Texture, normal: Texture): void {
    this.shared.uRockAlbedo.value = albedo;
    this.shared.uRockNormal.value = normal;
    if (this.shapes.length === 0) this.shapes = buildAsteroidShapes();
    if (this.materials.length === 0) this.materials = [this.makeMaterial(false), this.makeMaterial(true)];
  }

  setTextures(albedo: Texture, normal: Texture): void {
    this.shared.uRockAlbedo.value = albedo;
    this.shared.uRockNormal.value = normal;
  }

  private makeMaterial(lod1: boolean): MeshStandardMaterial {
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.55 });
    if (lod1) m.defines = { ROCK_LOD1: '' };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${vertexPars}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexChunk}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${fragPars}`)
        .replace('#include <map_fragment>', albedoChunk)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(rockA.a, 0.3, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normalChunk}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissiveChunk}`);
    };
    m.customProgramCacheKey = () => (lod1 ? 'asteroid-lod1' : 'asteroid-lod0');
    return m;
  }

  /** Bangun ulang lapisan & buffer instance sesuai preset (jumlah asteroid, LOD). */
  applyPreset(preset: GraphicsPreset): void {
    this.lodBias = preset.asteroidLodBias;
    const key = `${preset.asteroidCount}`;
    if (key === this.presetKey || this.materials.length === 0) return;
    this.presetKey = key;
    this.disposeBatches();
    const farCount = Math.max(60, Math.round(preset.asteroidCount * ASTEROID_FAR_SHARE));
    const nearCount = Math.max(200, preset.asteroidCount - farCount);
    const a = ASTEROIDS;
    this.layers = [
      new FieldLayer(nearCount, a.nearDensity, a.nearMinRadius, a.nearMaxRadius, a.nearPareto, Infinity, 4242, 0.22, 700),
      new FieldLayer(farCount, a.farDensity, a.farMinRadius, a.farMaxRadius, a.farPareto, a.maxFarBox, 777, 0.03, 1400),
    ];
    const total = this.layers[0].n + this.layers[1].n;
    for (let v = 0; v < ASTEROID_VARIANTS; v++) {
      for (let lod = 0; lod < 2; lod++) {
        // Varian dibagi rata (1/5); cadangan untuk fluktuasi acak.
        const capacity = Math.ceil(total * 0.26) + 32;
        this.batches.push(this.makeBatch(this.shapes[v].lods[lod], this.materials[lod], capacity, lod === 0));
      }
    }
  }

  private makeBatch(geometry: BufferGeometry, material: MeshStandardMaterial, capacity: number, detailed: boolean): Batch {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const colors = new Float32Array(capacity * 3);
    mesh.instanceColor = new InstancedBufferAttribute(colors, 3);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    const heat = new Float32Array(capacity);
    const heatAttr = new InstancedBufferAttribute(heat, 1);
    heatAttr.setUsage(DynamicDrawUsage);
    // Geometri dipakai bersama antar batch; atribut instance dipasang lewat salinan ringan.
    const geo = geometry.clone();
    geo.setAttribute('aHeat', heatAttr);
    mesh.geometry = geo;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = detailed;
    mesh.receiveShadow = detailed;
    this.group.add(mesh);
    return { mesh, matrices: mesh.instanceMatrix.array as Float32Array, colors, heat, heatAttr, capacity, count: 0 };
  }

  private disposeBatches(): void {
    for (const b of this.batches) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mesh.dispose();
    }
    this.batches = [];
  }

  /** Reset misi: semua asteroid hidup lagi, orbit kembali ke awal. */
  reset(): void {
    this.drift.set(0, 0, 0);
    this.time = 0;
    for (const l of this.layers) {
      l.alive.fill(1);
      l.invalidate();
    }
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  /** Kecepatan aliran debris (m/s) di sekitar titik `center`. */
  orbitVelocityAt(center: Vector3, out: Vector3): Vector3 {
    const rho = Math.hypot(center.x, center.z);
    if (rho <= 1) return out.set(0, 0, 0);
    return out.set(center.z / rho, 0, -center.x / rho).multiplyScalar(orbitSpeed(rho));
  }

  /**
   * VOID BENCH: matikan asteroid yang akan disinggung jalur tetap (pesawat &
   * kamera), supaya kamera tidak menembus batu. Dihitung sekali sebelum run.
   * Per sampel s: `centers` (pusat kotak), `drifts` (drift orbit), dan
   * `probes` (probesPerSample titik xyz). Setiap titik dibandingkan sebagai
   * kapsul dari sampel s ke s+1, jadi gerak cepat pun tidak ada yang lolos.
   * @returns jumlah asteroid yang dimatikan
   */
  clearCorridor(samples: number, centers: Float32Array, drifts: Float32Array, probes: Float32Array, probesPerSample: number, clearance: number): number {
    let removed = 0;
    for (const l of this.layers) {
      const L = l.box;
      const invL = 1 / L;
      const fadeEnd2 = l.fadeEnd * l.fadeEnd;
      for (let s = 0; s < samples; s++) {
        const s3 = s * 3;
        const cx = centers[s3];
        const cy = centers[s3 + 1];
        const cz = centers[s3 + 2];
        const dx0 = drifts[s3] - cx;
        const dy0 = drifts[s3 + 1] - cy;
        const dz0 = drifts[s3 + 2] - cz;
        const next = Math.min(samples - 1, s + 1);
        for (let i = 0; i < l.n; i++) {
          if (l.alive[i] === 0) continue;
          const i3 = i * 3;
          let rx = l.base[i3] + dx0;
          let ry = l.base[i3 + 1] + dy0;
          let rz = l.base[i3 + 2] + dz0;
          rx -= Math.floor(rx * invL + 0.5) * L;
          ry -= Math.floor(ry * invL + 0.5) * L;
          rz -= Math.floor(rz * invL + 0.5) * L;
          if (rx * rx + ry * ry + rz * rz > fadeEnd2) continue;
          const wx = cx + rx;
          const wy = cy + ry;
          const wz = cz + rz;
          const reach = l.radius[i] * this.shapes[l.variant[i]].maxRadius + clearance;
          const reach2 = reach * reach;
          for (let p = 0; p < probesPerSample; p++) {
            const a = (s * probesPerSample + p) * 3;
            const b = (next * probesPerSample + p) * 3;
            const ax = probes[a];
            const ay = probes[a + 1];
            const az = probes[a + 2];
            const sx = probes[b] - ax;
            const sy = probes[b + 1] - ay;
            const sz = probes[b + 2] - az;
            const qx = wx - ax;
            const qy = wy - ay;
            const qz = wz - az;
            const len2 = sx * sx + sy * sy + sz * sz;
            let u = len2 > 1e-9 ? (qx * sx + qy * sy + qz * sz) / len2 : 0;
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const ex = qx - sx * u;
            const ey = qy - sy * u;
            const ez = qz - sz * u;
            if (ex * ex + ey * ey + ez * ez < reach2) {
              l.alive[i] = 0;
              removed++;
              break;
            }
          }
        }
      }
    }
    return removed;
  }

  /**
   * @param center pusat kotak (posisi pesawat)
   * @param camera kamera aktif (culling & LOD)
   * @param dt waktu dunia frame ini
   */
  update(center: Vector3, camera: Camera, dt: number, drift: Vector3 | null = null): void {
    if (this.layers.length === 0) return;
    this.time += dt;
    // Orbit: debris mengalir searah putaran piringan, makin cepat dekat KALA.
    this.orbitVelocityAt(center, this.orbitVelocity);
    // VOID BENCH memberi drift dari tabel (fungsi waktu jalur, sama di setiap run).
    if (drift) this.drift.copy(drift);
    else this.drift.addScaledVector(this.orbitVelocity, dt);

    _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_vp);
    const camPos = camera.position;
    for (const b of this.batches) b.count = 0;
    this.drawn = 0;
    for (let li = 0; li < this.layers.length; li++) this.updateLayer(this.layers[li], center, camPos);
    for (const b of this.batches) {
      const m = b.mesh;
      m.count = b.count;
      if (b.count === 0) continue;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, b.count * 16);
      m.instanceMatrix.needsUpdate = true;
      const ic = m.instanceColor!;
      ic.clearUpdateRanges();
      ic.addUpdateRange(0, b.count * 3);
      ic.needsUpdate = true;
      b.heatAttr.clearUpdateRanges();
      b.heatAttr.addUpdateRange(0, b.count);
      b.heatAttr.needsUpdate = true;
      this.drawn += b.count;
    }
  }

  private updateLayer(l: FieldLayer, center: Vector3, camPos: Vector3): void {
    const L = l.box;
    const invL = 1 / L;
    const cx = center.x;
    const cy = center.y;
    const cz = center.z;
    const dx0 = this.drift.x - cx;
    const dy0 = this.drift.y - cy;
    const dz0 = this.drift.z - cz;
    const fadeStart = l.fadeStart;
    const fadeEnd = l.fadeEnd;
    const fadeEnd2 = fadeEnd * fadeEnd;
    const nearR2 = l.nearRadius * l.nearRadius;
    const lodBias = this.lodBias;
    const t = this.time;
    // Pembaruan zona bergilir: seluruh lapisan tersegarkan tiap ~0,5 s.
    l.advanceSlice(Math.ceil(l.n / 30));
    const rrStart = l.sliceStart;
    const rrCount = l.sliceCount;
    l.nearCount = 0;

    for (let i = 0; i < l.n; i++) {
      l.effRadius[i] = 0;
      if (l.alive[i] === 0) continue;
      const i3 = i * 3;
      // Posisi relatif terhadap pusat, dibungkus ke [-L/2, L/2).
      let rx = l.base[i3] + dx0;
      let ry = l.base[i3 + 1] + dy0;
      let rz = l.base[i3 + 2] + dz0;
      const kx = Math.floor(rx * invL + 0.5);
      const ky = Math.floor(ry * invL + 0.5);
      const kz = Math.floor(rz * invL + 0.5);
      rx -= kx * L;
      ry -= ky * L;
      rz -= kz * L;
      const d2 = rx * rx + ry * ry + rz * rz;
      if (d2 > fadeEnd2) continue;
      const wx = cx + rx;
      const wy = cy + ry;
      const wz = cz + rz;
      const key = (kx * 73856093) ^ (ky * 19349663) ^ (kz * 83492791);
      const inSlice = (i - rrStart + l.n) % l.n < rrCount;
      if (key !== l.wrapKey[i] || inSlice) {
        l.wrapKey[i] = key;
        l.refreshZone(i, wx, wy, wz);
      }
      const presence = l.presence[i];
      if (presence <= 0.001) continue;
      const dist = Math.sqrt(d2);
      const edge = dist <= fadeStart ? 1 : 1 - smooth01((dist - fadeStart) / (fadeEnd - fadeStart));
      const r = l.radius[i] * l.zoneSize[i] * presence * edge;
      if (r < 0.05) continue;
      l.effRadius[i] = r;
      l.world[i3] = wx;
      l.world[i3 + 1] = wy;
      l.world[i3 + 2] = wz;
      if (d2 < nearR2) l.near[l.nearCount++] = i;

      // Frustum culling (radius batas varian).
      const v = l.variant[i];
      _sphere.center.set(wx, wy, wz);
      _sphere.radius = r * this.shapes[v].maxRadius;
      if (!_frustum.intersectsSphere(_sphere)) continue;

      // LOD dari rasio jarak kamera / radius.
      const ex = wx - camPos.x;
      const ey = wy - camPos.y;
      const ez = wz - camPos.z;
      const camDist = Math.sqrt(ex * ex + ey * ey + ez * ez);
      const lod = camDist < lodBias * r ? 0 : 1;
      const batch = this.batches[v * 2 + lod];
      if (batch.count >= batch.capacity) continue;
      const slot = batch.count++;

      // Rotasi: orientasi awal ⊗ putaran di sumbu acak.
      const ang = t * l.spinRate[i] * l.zoneSpin[i] * 0.5;
      const s = Math.sin(ang);
      const c = Math.cos(ang);
      const ax = l.axis[i3] * s;
      const ay = l.axis[i3 + 1] * s;
      const az = l.axis[i3 + 2] * s;
      const i4 = i * 4;
      const qx0 = l.quat[i4];
      const qy0 = l.quat[i4 + 1];
      const qz0 = l.quat[i4 + 2];
      const qw0 = l.quat[i4 + 3];
      const qx = qw0 * ax + qx0 * c + qy0 * az - qz0 * ay;
      const qy = qw0 * ay - qx0 * az + qy0 * c + qz0 * ax;
      const qz = qw0 * az + qx0 * ay - qy0 * ax + qz0 * c;
      const qw = qw0 * c - qx0 * ax - qy0 * ay - qz0 * az;
      writeMatrix(batch.matrices, slot * 16, qx, qy, qz, qw, r, wx, wy, wz);
      const c3 = slot * 3;
      batch.colors[c3] = l.tint[i3];
      batch.colors[c3 + 1] = l.tint[i3 + 1];
      batch.colors[c3 + 2] = l.tint[i3 + 2];
      batch.heat[slot] = l.heat[i];
    }
  }

  /**
   * Tabrakan sapuan: segmen p0→p1 (lintasan pesawat frame ini) dengan bola
   * radius `radius` terhadap asteroid dekat. Mengembalikan tabrakan terdekat
   * atau null. Hasil dipakai ulang (jangan disimpan).
   */
  collide(p0: Vector3, p1: Vector3, radius: number): AsteroidHit | null {
    let best = Infinity;
    let found = false;
    const sx = p1.x - p0.x;
    const sy = p1.y - p0.y;
    const sz = p1.z - p0.z;
    const segLen2 = sx * sx + sy * sy + sz * sz;
    for (let li = 0; li < this.layers.length; li++) {
      const l = this.layers[li];
      for (let k = 0; k < l.nearCount; k++) {
        const i = l.near[k];
        const r = l.effRadius[i] * 0.94 + radius;
        const i3 = i * 3;
        const cx = l.world[i3] - p0.x;
        const cy = l.world[i3 + 1] - p0.y;
        const cz = l.world[i3 + 2] - p0.z;
        // Titik terdekat pada segmen.
        let u = segLen2 > 1e-9 ? (cx * sx + cy * sy + cz * sz) / segLen2 : 0;
        u = Math.min(1, Math.max(0, u));
        const qx = cx - sx * u;
        const qy = cy - sy * u;
        const qz = cz - sz * u;
        const d2 = qx * qx + qy * qy + qz * qz;
        if (d2 < r * r && u < best) {
          best = u;
          found = true;
          this.hit.layer = li;
          this.hit.index = i;
          this.hit.center.set(l.world[i3], l.world[i3 + 1], l.world[i3 + 2]);
          this.hit.radius = l.effRadius[i] * 0.94;
        }
      }
    }
    if (!found) return null;
    this.hit.velocity.copy(this.orbitVelocity);
    return this.hit;
  }

  /** Hancurkan asteroid (batu kecil saat ditabrak). */
  destroy(hit: AsteroidHit): void {
    const l = this.layers[hit.layer];
    if (l) l.alive[hit.index] = 0;
  }

  /** Asteroid terdekat di depan (untuk peringatan HUD / audio), jarak permukaan dalam meter. */
  nearestAhead(pos: Vector3, forward: Vector3, maxDist: number): number {
    let best = maxDist;
    for (const l of this.layers) {
      for (let k = 0; k < l.nearCount; k++) {
        const i = l.near[k];
        const i3 = i * 3;
        const dx = l.world[i3] - pos.x;
        const dy = l.world[i3 + 1] - pos.y;
        const dz = l.world[i3 + 2] - pos.z;
        const along = dx * forward.x + dy * forward.y + dz * forward.z;
        if (along <= 0) continue;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - l.effRadius[i];
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** Asteroid hidup terdekat (lapisan dekat) dengan radius ≥ minRadius — untuk tes. */
  findNear(pos: Vector3, minRadius: number, out: Vector3): number {
    const l = this.layers[0];
    if (!l) return 0;
    let best = Infinity;
    let radius = 0;
    for (let k = 0; k < l.nearCount; k++) {
      const i = l.near[k];
      if (l.effRadius[i] < minRadius) continue;
      const i3 = i * 3;
      const d = Math.hypot(l.world[i3] - pos.x, l.world[i3 + 1] - pos.y, l.world[i3 + 2] - pos.z);
      if (d < best) {
        best = d;
        radius = l.effRadius[i];
        out.set(l.world[i3], l.world[i3 + 1], l.world[i3 + 2]);
      }
    }
    return radius;
  }

  /** Statistik untuk debug/tes. */
  get stats(): { layers: number[]; boxes: number[]; drawn: number } {
    return { layers: this.layers.map((l) => l.n), boxes: this.layers.map((l) => Math.round(l.box)), drawn: this.drawn };
  }

  dispose(): void {
    this.disposeBatches();
    for (const s of this.shapes) for (const g of s.lods) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

function smooth01(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Matrix4.compose (rotasi quaternion + skala seragam + posisi) langsung ke array. */
function writeMatrix(te: Float32Array, o: number, x: number, y: number, z: number, w: number, s: number, px: number, py: number, pz: number): void {
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  te[o] = (1 - (yy + zz)) * s;
  te[o + 1] = (xy + wz) * s;
  te[o + 2] = (xz - wy) * s;
  te[o + 3] = 0;
  te[o + 4] = (xy - wz) * s;
  te[o + 5] = (1 - (xx + zz)) * s;
  te[o + 6] = (yz + wx) * s;
  te[o + 7] = 0;
  te[o + 8] = (xz + wy) * s;
  te[o + 9] = (yz - wx) * s;
  te[o + 10] = (1 - (xx + yy)) * s;
  te[o + 11] = 0;
  te[o + 12] = px;
  te[o + 13] = py;
  te[o + 14] = pz;
  te[o + 15] = 1;
}
