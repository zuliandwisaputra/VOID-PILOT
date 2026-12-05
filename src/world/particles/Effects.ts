import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  PointLight,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Scene,
} from 'three';
import { Random } from '../../core/Random';
import shockFrag from '../../shaders/shockwave.frag';
import shockVert from '../../shaders/shockwave.vert';
import sparksFrag from '../../shaders/sparks.frag';
import sparksVert from '../../shaders/sparks.vert';
import { createGlowMaterial, createGlowMesh } from '../ship/EngineFlame';

/** Kapasitas ring buffer percikan (cukup untuk ledakan + beberapa benturan). */
const SPARK_CAPACITY = 6144;

const _v = new Vector3();

interface Flash {
  mesh: Mesh;
  mat: ShaderMaterial;
  age: number;
  life: number;
  size: number;
  intensity: number;
}

interface Shock {
  mesh: Mesh;
  mat: ShaderMaterial;
  age: number;
  life: number;
  radius: number;
}

export interface BurstOptions {
  count: number;
  /** Kecepatan acak (m/s): min..max. */
  speedMin: number;
  speedMax: number;
  /** Kecepatan dasar yang diwarisi (mis. kecepatan pesawat). */
  inherit?: Vector3;
  /** Arah utama (opsional) dan seberapa tersebar (0 = searah, 1 = bola penuh). */
  direction?: Vector3;
  spread?: number;
  color: Color;
  /** Variasi warna: dicampur ke putih (0..1). */
  whiteMix?: number;
  sizeMin: number;
  sizeMax: number;
  lifeMin: number;
  lifeMax: number;
  drag?: number;
}

/**
 * Efek sesaat: percikan benturan, serpihan batu, kilatan cahaya, gelombang
 * kejut, dan lampu kilat (ledakan pesawat, sel energi diambil). Semua objek
 * dibuat di awal (pool), tidak ada alokasi saat efek dipicu.
 */
export class Effects {
  readonly group = new Group();
  private readonly points: Points;
  private readonly sparkMat: ShaderMaterial;
  private readonly spawn: BufferAttribute;
  private readonly vel: BufferAttribute;
  private readonly col: BufferAttribute;
  private readonly drag: BufferAttribute;
  private head = 0;
  private time = 0;
  private dirtyFrom = -1;
  private dirtyCount = 0;
  private readonly rng = new Random(31337);
  private readonly flashes: Flash[] = [];
  private readonly shocks: Shock[] = [];
  /** Lampu kilat (selalu ada di scene, intensitas 0 saat diam → tidak memicu kompilasi ulang shader). */
  readonly light: PointLight;
  private lightAge = 0;
  private lightLife = 1;
  private lightPeak = 0;
  private readonly tmpColor = new Color();
  private readonly attrs: BufferAttribute[];

  constructor(scene: Scene) {
    const geo = new BufferGeometry();
    this.spawn = new BufferAttribute(new Float32Array(SPARK_CAPACITY * 4).fill(-1e6), 4);
    this.vel = new BufferAttribute(new Float32Array(SPARK_CAPACITY * 4), 4);
    this.col = new BufferAttribute(new Float32Array(SPARK_CAPACITY * 4), 4);
    this.drag = new BufferAttribute(new Float32Array(SPARK_CAPACITY), 1);
    this.attrs = [this.spawn, this.vel, this.col, this.drag];
    for (const a of this.attrs) a.setUsage(DynamicDrawUsage);
    // Posisi dihitung di shader; atribut position hanya untuk jumlah vertex.
    geo.setAttribute('position', new BufferAttribute(new Float32Array(SPARK_CAPACITY * 3), 3));
    geo.setAttribute('aSpawn', this.spawn);
    geo.setAttribute('aVel', this.vel);
    geo.setAttribute('aColor', this.col);
    geo.setAttribute('aDrag', this.drag);
    this.sparkMat = new ShaderMaterial({
      vertexShader: sparksVert,
      fragmentShader: sparksFrag,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uPixelScale: { value: 600 }, uMaxSize: { value: 36 } },
    });
    this.points = new Points(geo, this.sparkMat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 13;
    this.group.add(this.points);

    for (let i = 0; i < 4; i++) {
      const mat = createGlowMaterial(new Color(1, 1, 1), 1, 0, 3);
      const mesh = createGlowMesh(mat);
      mesh.visible = false;
      mesh.renderOrder = 14;
      this.group.add(mesh);
      this.flashes.push({ mesh, mat, age: 1, life: 1, size: 1, intensity: 0 });
    }
    const shellGeo = new SphereGeometry(1, 48, 24);
    for (let i = 0; i < 3; i++) {
      const mat = new ShaderMaterial({
        vertexShader: shockVert,
        fragmentShader: shockFrag,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: BackSide,
        uniforms: { uColor: { value: new Color() }, uIntensity: { value: 0 } },
      });
      const mesh = new Mesh(shellGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 12;
      this.group.add(mesh);
      this.shocks.push({ mesh, mat, age: 1, life: 1, radius: 1 });
    }
    this.light = new PointLight(new Color(1, 0.6, 0.3), 0, 700, 2);
    scene.add(this.light);
  }

  setPixelScale(scale: number): void {
    this.sparkMat.uniforms.uPixelScale.value = scale;
  }

  /** Semburan partikel di `pos`. */
  burst(pos: Vector3, o: BurstOptions): void {
    const n = Math.min(o.count, SPARK_CAPACITY >> 1);
    const s = this.spawn.array as Float32Array;
    const v = this.vel.array as Float32Array;
    const c = this.col.array as Float32Array;
    const d = this.drag.array as Float32Array;
    const spread = o.spread ?? 1;
    const start = this.head;
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % SPARK_CAPACITY;
      // Arah acak di bola, dibelokkan ke arah utama jika ada.
      const z = this.rng.range(-1, 1);
      const t = this.rng.range(0, Math.PI * 2);
      const r = Math.sqrt(1 - z * z);
      _v.set(r * Math.cos(t), z, r * Math.sin(t));
      if (o.direction) _v.lerp(o.direction, 1 - spread).normalize();
      const speed = this.rng.range(o.speedMin, o.speedMax);
      s[i * 4] = pos.x + _v.x * 0.5;
      s[i * 4 + 1] = pos.y + _v.y * 0.5;
      s[i * 4 + 2] = pos.z + _v.z * 0.5;
      s[i * 4 + 3] = this.time;
      v[i * 4] = _v.x * speed + (o.inherit?.x ?? 0);
      v[i * 4 + 1] = _v.y * speed + (o.inherit?.y ?? 0);
      v[i * 4 + 2] = _v.z * speed + (o.inherit?.z ?? 0);
      v[i * 4 + 3] = this.rng.range(o.lifeMin, o.lifeMax);
      this.tmpColor.copy(o.color).lerp(WHITE, this.rng.next() * (o.whiteMix ?? 0));
      c[i * 4] = this.tmpColor.r;
      c[i * 4 + 1] = this.tmpColor.g;
      c[i * 4 + 2] = this.tmpColor.b;
      c[i * 4 + 3] = this.rng.range(o.sizeMin, o.sizeMax);
      d[i] = o.drag ?? 1.2;
    }
    this.markDirty(start, n);
  }

  private markDirty(start: number, n: number): void {
    // Rentang upload sederhana: gabungkan semua tulisan frame ini (bisa membungkus → upload penuh).
    if (this.dirtyFrom < 0) {
      this.dirtyFrom = start;
      this.dirtyCount = n;
    } else {
      this.dirtyCount += n;
    }
  }

  /** Kilatan cahaya billboard. */
  flash(pos: Vector3, color: Color, size: number, intensity: number, life: number): void {
    let f = this.flashes[0];
    for (const x of this.flashes) if (x.age / x.life > f.age / f.life) f = x;
    f.mesh.position.copy(pos);
    f.mat.uniforms.uColor.value.copy(color);
    f.age = 0;
    f.life = life;
    f.size = size;
    f.intensity = intensity;
    f.mesh.visible = true;
  }

  /** Gelombang kejut: cangkang bola yang mengembang. */
  shockwave(pos: Vector3, color: Color, radius: number, life: number): void {
    let s = this.shocks[0];
    for (const x of this.shocks) if (x.age / x.life > s.age / s.life) s = x;
    s.mesh.position.copy(pos);
    s.mat.uniforms.uColor.value.copy(color);
    s.age = 0;
    s.life = life;
    s.radius = radius;
    s.mesh.visible = true;
  }

  /** Lampu titik sesaat (menerangi asteroid di sekitar ledakan). */
  lightFlash(pos: Vector3, color: Color, intensity: number, life: number): void {
    this.light.position.copy(pos);
    this.light.color.copy(color);
    this.lightPeak = intensity;
    this.lightAge = 0;
    this.lightLife = life;
  }

  /** Kunci seed acak (VOID BENCH: percikan identik di setiap run). */
  reseed(seed: number): void {
    this.rng.reset(seed);
  }

  /** Hapus semua efek (restart misi). */
  clear(): void {
    (this.spawn.array as Float32Array).fill(-1e6);
    this.spawn.needsUpdate = true;
    for (const f of this.flashes) {
      f.age = f.life;
      f.mesh.visible = false;
    }
    for (const s of this.shocks) {
      s.age = s.life;
      s.mesh.visible = false;
    }
    this.lightPeak = 0;
    this.light.intensity = 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.sparkMat.uniforms.uTime.value = this.time;
    if (this.dirtyFrom >= 0) {
      const n = Math.min(this.dirtyCount, SPARK_CAPACITY);
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        const size = a.itemSize;
        if (this.dirtyFrom + n <= SPARK_CAPACITY) a.addUpdateRange(this.dirtyFrom * size, n * size);
        else a.addUpdateRange(0, SPARK_CAPACITY * size);
        a.needsUpdate = true;
      }
      this.dirtyFrom = -1;
      this.dirtyCount = 0;
    }
    for (const f of this.flashes) {
      if (!f.mesh.visible) continue;
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.mesh.visible = false;
        continue;
      }
      f.mat.uniforms.uIntensity.value = f.intensity * Math.pow(1 - t, 2.2);
      f.mat.uniforms.uSize.value = f.size * (0.6 + 0.6 * Math.sqrt(t));
    }
    for (const s of this.shocks) {
      if (!s.mesh.visible) continue;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      s.mesh.scale.setScalar(Math.max(0.01, s.radius * ease));
      s.mat.uniforms.uIntensity.value = 2.4 * Math.pow(1 - t, 1.5);
    }
    if (this.lightPeak > 0) {
      this.lightAge += dt;
      const t = Math.min(1, this.lightAge / this.lightLife);
      this.light.intensity = this.lightPeak * Math.pow(1 - t, 2);
      if (t >= 1) this.lightPeak = 0;
    }
  }
}

const WHITE = new Color(1, 1, 1);
