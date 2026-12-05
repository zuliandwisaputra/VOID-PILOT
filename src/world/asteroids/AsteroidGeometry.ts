import { BufferAttribute, IcosahedronGeometry, type BufferGeometry } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../../core/Random';
import { fbm3, ridged3, smoothstep } from './noise';

/** Jumlah varian bentuk asteroid (PRD: 5 varian, noise displacement). */
export const ASTEROID_VARIANTS = 5;

/** Detail icosphere per LOD (subdivisi linear per sisi): LOD0 ≈ 5.800 segitiga, LOD1 = 500. */
const LOD_DETAIL = [16, 4] as const;

export interface AsteroidShape {
  /** Geometri per LOD (0 = detail, 1 = kasar). Radius rata-rata = 1. */
  lods: [BufferGeometry, BufferGeometry];
  /** Radius maksimum (untuk culling). */
  maxRadius: number;
}

interface Crater {
  x: number;
  y: number;
  z: number;
  /** Radius sudut (radian). */
  size: number;
  depth: number;
}

interface ShapeParams {
  scale: [number, number, number];
  lumps: number;
  lumpFreq: number;
  ridge: number;
  craters: Crater[];
  /** Dua lobus (contact binary). */
  binary: number;
  /** Bidang potong (pecahan datar). */
  cut: [number, number, number, number] | null;
  seed: number;
}

/** Cari arah acak seragam di bola. */
function randomDir(rng: Random): [number, number, number] {
  const z = rng.range(-1, 1);
  const t = rng.range(0, Math.PI * 2);
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(t), z, r * Math.sin(t)];
}

function makeParams(variant: number): ShapeParams {
  const rng = new Random(9001 + variant * 7919);
  const craters: Crater[] = [];
  const craterCount = [11, 18, 6, 12, 9][variant];
  for (let i = 0; i < craterCount; i++) {
    const [x, y, z] = randomDir(rng);
    // Ukuran kawah mengikuti distribusi pangkat: banyak kecil, sedikit besar.
    const size = 0.12 + Math.pow(rng.next(), 2.6) * 0.5;
    craters.push({ x, y, z, size, depth: size * rng.range(0.22, 0.36) });
  }
  switch (variant) {
    case 0: // kentang lonjong
      return { scale: [1.38, 0.84, 0.92], lumps: 0.3, lumpFreq: 1.2, ridge: 0.035, craters, binary: 0, cut: null, seed: 11 };
    case 1: // bongkah bulat penuh kawah
      return { scale: [1.05, 0.95, 1.0], lumps: 0.2, lumpFreq: 1.6, ridge: 0.03, craters, binary: 0, cut: null, seed: 23 };
    case 2: // serpihan bersudut tajam
      return { scale: [1.2, 0.72, 1.05], lumps: 0.42, lumpFreq: 0.9, ridge: 0.09, craters, binary: 0, cut: [0.3, 0.85, -0.2, 0.55], seed: 37 };
    case 3: // biner kontak (dua lobus menyatu)
      return { scale: [1.0, 0.86, 0.9], lumps: 0.22, lumpFreq: 1.4, ridge: 0.04, craters, binary: 1, cut: null, seed: 41 };
    default: // pecahan pipih dengan bidang patah
      return { scale: [1.22, 0.58, 1.06], lumps: 0.28, lumpFreq: 1.3, ridge: 0.05, craters, binary: 0, cut: [-0.5, 0.2, 0.84, 0.62], seed: 53 };
  }
}

/** smooth max/min polinomial. */
function smax(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}
function smin(a: number, b: number, k: number): number {
  return -smax(-a, -b, k);
}

/** Jarak dari origin ke permukaan bola (C, a) sepanjang arah d (origin di dalam bola). */
function rayToSphere(dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, a: number): number {
  const b = dx * cx + dy * cy + dz * cz;
  const c = cx * cx + cy * cy + cz * cz - a * a;
  return b + Math.sqrt(Math.max(0, b * b - c));
}

/**
 * Radius permukaan asteroid pada arah satuan (x, y, z).
 * Mengembalikan [radius akhir, radius bentuk kasar tanpa detail].
 */
function surface(p: ShapeParams, x: number, y: number, z: number, out: [number, number]): void {
  // Bentuk dasar: elipsoid (atau dua lobus untuk biner kontak).
  const sx = x / p.scale[0];
  const sy = y / p.scale[1];
  const sz = z / p.scale[2];
  let base = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz);
  if (p.binary > 0) {
    const r1 = rayToSphere(x, y, z, 0.52, 0.04, 0, 0.74);
    const r2 = rayToSphere(x, y, z, -0.48, -0.06, 0.08, 0.62);
    base = smax(r1, r2, 0.35) * 0.98;
  }
  // Tonjolan besar.
  const f = p.lumpFreq;
  const s = p.seed;
  const lump = (fbm3(x * f + s, y * f, z * f, 3, s) - 0.5) * 2 * p.lumps;
  let r = base * (1 + lump);
  if (p.cut) {
    // Bidang patah: radius dibatasi oleh bidang (n · p = d) dengan sambungan halus.
    const [nx, ny, nz, d] = p.cut;
    const nd = x * nx + y * ny + z * nz;
    if (nd > 0.05) r = smin(r, (d * 1.25) / nd, 0.18);
  }
  const coarse = r;
  // Kawah: mangkuk + bibir menonjol.
  let crater = 0;
  for (const c of p.craters) {
    const dot = Math.min(1, Math.max(-1, x * c.x + y * c.y + z * c.z));
    const ang = Math.acos(dot);
    const t = ang / c.size;
    if (t < 1.6) {
      const bowl = t < 1 ? (t * t - 1) * c.depth : 0;
      const rimX = (t - 1) / 0.28;
      const rim = c.depth * 0.32 * Math.exp(-rimX * rimX);
      crater += bowl * smoothstep(1.0, 0.7, t) + rim;
    }
  }
  // Detail menengah & halus.
  const mid = (fbm3(x * 3.4 + 7, y * 3.4, z * 3.4, 3, s + 5) - 0.5) * 0.09;
  const fine = (ridged3(x * 6.5, y * 6.5 + 3, z * 6.5, 3, s + 9) - 0.45) * p.ridge;
  r += r * (crater + mid + fine);
  out[0] = r;
  out[1] = coarse;
}

function buildLod(params: ShapeParams, detail: number): { geo: BufferGeometry; mean: number; max: number } {
  let geo: BufferGeometry = new IcosahedronGeometry(1, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo, 1e-5);
  const pos = geo.getAttribute('position') as BufferAttribute;
  const cavity = new Float32Array(pos.count);
  const res: [number, number] = [0, 0];
  let sum = 0;
  let max = 0;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const l = Math.hypot(x, y, z);
    x /= l;
    y /= l;
    z /= l;
    surface(params, x, y, z, res);
    const r = res[0];
    pos.setXYZ(i, x * r, y * r, z * r);
    // Cekungan (kawah, celah) lebih gelap: AO murah yang ikut di vertex.
    cavity[i] = Math.min(1.12, Math.max(0.3, 0.86 + ((r - res[1]) / res[1]) * 3.2));
    sum += r;
    max = Math.max(max, r);
  }
  geo.setAttribute('aCavity', new BufferAttribute(cavity, 1));
  return { geo, mean: sum / pos.count, max };
}

/**
 * Bangun 5 varian asteroid × 2 LOD. Kedua LOD memakai fungsi bentuk yang
 * sama sehingga siluetnya cocok saat berganti LOD. Radius rata-rata
 * dinormalisasi ke 1 supaya skala instance = radius tabrakan (meter).
 */
export function buildAsteroidShapes(): AsteroidShape[] {
  const shapes: AsteroidShape[] = [];
  for (let v = 0; v < ASTEROID_VARIANTS; v++) {
    const params = makeParams(v);
    const lod0 = buildLod(params, LOD_DETAIL[0]);
    const lod1 = buildLod(params, LOD_DETAIL[1]);
    const k = 1 / lod0.mean;
    for (const g of [lod0.geo, lod1.geo]) {
      g.scale(k, k, k);
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
    shapes.push({ lods: [lod0.geo, lod1.geo], maxRadius: lod0.max * k });
  }
  return shapes;
}
