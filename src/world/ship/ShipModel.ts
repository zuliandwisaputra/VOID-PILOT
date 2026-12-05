import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Matrix4,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { PALETTE } from '../../config/constants';
import hullPanels from '../../shaders/chunks/hullPanels.glsl';
import hullPanelsFragment from '../../shaders/chunks/hullPanelsFragment.glsl';
import hullPanelsVertex from '../../shaders/chunks/hullPanelsVertex.glsl';

/**
 * Nama anchor yang dipakai sistem lain. Model GLB dari Blender (Sesi 5)
 * memakai nama empty yang sama, jadi efek tinggal menempel ke anchor.
 */
export const SHIP_ANCHORS = ['engineL', 'engineR', 'navL', 'navR', 'navTail', 'beacon', 'cockpit'] as const;
export type ShipAnchor = (typeof SHIP_ANCHORS)[number];

export interface ShipModelParts {
  root: Group;
  /** Badan luar pesawat (disembunyikan di kamera kokpit). */
  exterior: Group;
  /** Interior kokpit (dasbor, layar, rangka) — hanya tampil di kamera kokpit. */
  cockpitInterior: Group;
  anchors: Record<ShipAnchor, Object3D>;
  /** Material inti nozzle (warnanya dinaikkan sesuai daya dorong). */
  engineCore: MeshBasicMaterial;
  /** Radius mulut nozzle (meter) untuk ukuran api. */
  nozzleRadius: number;
  dispose(): void;
}

/** Tambahkan garis panel prosedural ke material PBR (shader di src/shaders/chunks). */
export function withPanels<T extends MeshStandardMaterial>(material: T, size: [number, number], groove = 1): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPanelSize = { value: new Vector2(size[0], size[1]) };
    shader.uniforms.uPanelGroove = { value: groove };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHullPos;\nvarying vec3 vHullNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${hullPanelsVertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${hullPanels}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${hullPanelsFragment}`);
  };
  material.customProgramCacheKey = () => `hull-panels-${size[0]}-${size[1]}-${groove}`;
  return material;
}

/**
 * Pesawat placeholder dari bentuk dasar yang rapi (PRD: "pakai placeholder
 * dari bentuk dasar yang rapi"). Skala 1 unit = 1 m, hidung menghadap −Z.
 * Panjang ±15,6 m, bentang sayap ±15 m: pesawat tempur ramping dengan kokpit
 * kaca, dua mesin besar di belakang, sayap menyapu ke belakang beraksen oranye.
 */
export function buildPlaceholderShip(): ShipModelParts {
  const root = new Group();
  root.name = 'ship-placeholder';
  // Badan luar dipisah dari anchor supaya bisa disembunyikan di kamera kokpit.
  const exterior = new Group();
  exterior.name = 'exterior';
  root.add(exterior);
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const track = <G extends BufferGeometry>(g: G): G => (geometries.push(g), g);

  // ── Material ────────────────────────────────────────────────────────────
  const hull = withPanels(
    new MeshPhysicalMaterial({ color: 0xb9c0ca, metalness: 0.42, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.18, envMapIntensity: 1.4 }),
    [1.6, 0.85],
  );
  const dark = withPanels(new MeshStandardMaterial({ color: 0x23282f, metalness: 0.55, roughness: 0.46, envMapIntensity: 1.2 }), [0.9, 0.6], 0.8);
  const accent = new MeshStandardMaterial({
    color: new Color(PALETTE.diskMain),
    metalness: 0.25,
    roughness: 0.36,
    emissive: new Color(PALETTE.diskMain),
    emissiveIntensity: 0.06,
  });
  const glass = new MeshPhysicalMaterial({
    color: 0x070d16,
    metalness: 0.2,
    roughness: 0.03,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
    emissive: new Color(0x0c4660),
    emissiveIntensity: 0.22,
  });
  const nozzleMat = new MeshStandardMaterial({ color: 0x3b332c, metalness: 1, roughness: 0.28, side: DoubleSide, envMapIntensity: 1.2 });
  const intakeMat = new MeshStandardMaterial({ color: 0x07080a, metalness: 0.4, roughness: 0.7 });
  const engineCore = new MeshBasicMaterial({ color: new Color(PALETTE.engine).multiplyScalar(4), toneMapped: false });
  materials.push(hull, dark, accent, glass, nozzleMat, intakeMat, engineCore);

  const add = (g: BufferGeometry, m: Material, parent: Object3D = exterior, name?: string): Mesh => {
    const mesh = new Mesh(track(g), m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (name) mesh.name = name;
    parent.add(mesh);
    return mesh;
  };

  // ── Badan (lathe sepanjang sumbu Z, penampang elips) ────────────────────
  // Titik profil: [radius, z] dari ekor ke hidung (z negatif = depan).
  const body: [number, number][] = [
    [0.58, 6.3],
    [0.8, 5.7],
    [1.0, 4.4],
    [1.14, 2.2],
    [1.2, 0.0],
    [1.16, -1.6],
    [1.04, -3.2],
    [0.86, -4.8],
    [0.62, -6.2],
    [0.36, -7.3],
    [0.14, -8.0],
    [0.0, -8.3],
  ];
  const fuselageGeo = new LatheGeometry(
    body.map(([r, z]) => new Vector2(r, -z)),
    40,
  );
  fuselageGeo.rotateX(-Math.PI / 2);
  fuselageGeo.scale(1, 0.74, 1);
  add(fuselageGeo, hull, exterior, 'fuselage');

  // Penutup belakang badan (teluk mesin gelap).
  const tailCap = new CircleGeometry(0.58, 32);
  tailCap.scale(1, 0.74, 1);
  tailCap.translate(0, 0, 6.3);
  add(tailCap, dark);

  // Lunas punggung: menyatukan kokpit dengan badan.
  const spineGeo = new SphereGeometry(1, 32, 16);
  spineGeo.scale(0.5, 0.42, 3.4);
  spineGeo.translate(0, 0.62, 0.6);
  add(spineGeo, hull);

  // Kanopi kokpit kaca.
  const canopyGeo = new SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5);
  canopyGeo.scale(0.6, 0.62, 2.0);
  canopyGeo.translate(0, 0.5, -3.7);
  add(canopyGeo, glass, exterior, 'canopy');
  // Rangka kanopi: lengkung melintang di belakang kepala pilot.
  const cross: Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * Math.PI;
    cross.push(new Vector3(0.53 * Math.cos(t), 0.5 + 0.548 * Math.sin(t), -2.4));
  }
  add(new TubeGeometry(new CatmullRomCurve3(cross), 24, 0.03, 6), dark);

  // Hidung: sensor gelap + intake dagu.
  const noseTipGeo = new CylinderGeometry(0.02, 0.13, 0.9, 16);
  noseTipGeo.rotateX(-Math.PI / 2);
  noseTipGeo.translate(0, 0, -8.35);
  add(noseTipGeo, dark);
  const chinGeo = new BoxGeometry(0.9, 0.28, 2.6);
  chinGeo.translate(0, -0.72, -2.4);
  add(chinGeo, dark);

  // Garis aksen oranye di sisi badan: potongan lathe tipis dengan profil
  // yang sama (sedikit lebih besar) supaya menempel rapi di permukaan.
  const stripeProfile = body.filter(([, z]) => z <= 2.3 && z >= -5).map(([r, z]) => new Vector2(r * 1.006, -z));
  for (const phi of [Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42 - 0.07]) {
    const band = new LatheGeometry(stripeProfile, 3, phi, 0.07);
    band.rotateX(-Math.PI / 2);
    band.scale(1, 0.74, 1);
    add(band, accent);
  }

  // ── Sayap menyapu ke belakang ───────────────────────────────────────────
  const wingShape = new Shape();
  const wingPts: [number, number][] = [
    [0.7, -2.6],
    [3.4, 0.0],
    [6.9, 3.1],
    [7.55, 3.45],
    [7.55, 4.35],
    [5.2, 4.45],
    [3.3, 5.5],
    [0.7, 5.6],
  ];
  wingShape.moveTo(wingPts[0][0], wingPts[0][1]);
  for (let i = 1; i < wingPts.length; i++) wingShape.lineTo(wingPts[i][0], wingPts[i][1]);
  wingShape.closePath();
  const wingGeo = new ExtrudeGeometry(wingShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.07, bevelSegments: 2 });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, 0.1, 0);

  // Aksen oranye ujung sayap (pita di tepi depan).
  const stripeShape = new Shape();
  const stripePts: [number, number][] = [
    [4.4, 1.15],
    [6.9, 3.1],
    [7.55, 3.45],
    [7.55, 3.95],
    [6.75, 3.62],
    [4.2, 1.6],
  ];
  stripeShape.moveTo(stripePts[0][0], stripePts[0][1]);
  for (let i = 1; i < stripePts.length; i++) stripeShape.lineTo(stripePts[i][0], stripePts[i][1]);
  stripeShape.closePath();
  const stripeGeo = new ExtrudeGeometry(stripeShape, { depth: 0.03, bevelEnabled: false });
  stripeGeo.rotateX(Math.PI / 2);
  stripeGeo.translate(0, 0.2, 0);

  // Panel gelap di sayap.
  const wingPanelShape = new Shape();
  const wpPts: [number, number][] = [
    [1.4, 1.2],
    [3.6, 2.6],
    [4.6, 4.2],
    [1.4, 4.6],
  ];
  wingPanelShape.moveTo(wpPts[0][0], wpPts[0][1]);
  for (let i = 1; i < wpPts.length; i++) wingPanelShape.lineTo(wpPts[i][0], wpPts[i][1]);
  wingPanelShape.closePath();
  const wingPanelGeo = new ExtrudeGeometry(wingPanelShape, { depth: 0.02, bevelEnabled: false });
  wingPanelGeo.rotateX(Math.PI / 2);
  wingPanelGeo.translate(0, 0.185, 0);

  for (const s of [-1, 1]) {
    const side = new Group();
    side.scale.x = s; // sisi kiri = cermin (three.js menangani determinan negatif)
    side.position.y = -0.32;
    side.rotation.z = s * -0.05; // sedikit anhedral
    exterior.add(side);
    add(wingGeo, hull, side, s < 0 ? 'wingL' : 'wingR');
    add(stripeGeo, accent, side);
    add(wingPanelGeo, dark, side);
  }

  // ── Mesin kembar ────────────────────────────────────────────────────────
  const nacelleProfile: [number, number][] = [
    [0.6, -0.2],
    [0.74, 0.3],
    [0.84, 1.4],
    [0.88, 3.4],
    [0.86, 5.4],
    [0.78, 6.6],
  ];
  const nacelleGeo = new LatheGeometry(
    nacelleProfile.map(([r, z]) => new Vector2(r, -z)).reverse(),
    36,
  );
  nacelleGeo.rotateX(-Math.PI / 2);
  const nozzleGeo = new CylinderGeometry(0.84, 0.78, 0.95, 36, 1, true);
  nozzleGeo.rotateX(Math.PI / 2);
  nozzleGeo.translate(0, 0, 7.05);
  const nozzleInnerGeo = new CylinderGeometry(0.6, 0.66, 0.6, 32, 1, true);
  nozzleInnerGeo.rotateX(Math.PI / 2);
  nozzleInnerGeo.translate(0, 0, 6.95);
  const coreGeo = new CircleGeometry(0.62, 32);
  coreGeo.translate(0, 0, 6.72);
  const intakeGeo = new CircleGeometry(0.6, 32);
  intakeGeo.rotateY(Math.PI);
  intakeGeo.translate(0, 0, -0.18);
  const ringGeo = new CylinderGeometry(0.9, 0.9, 0.18, 36, 1, true);
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.translate(0, 0, 5.2);
  const pylonGeo = new BoxGeometry(0.9, 0.42, 4.6);
  pylonGeo.translate(0, 0, 3.1);

  const NOZZLE_Z = 7.52;
  const ENGINE_X = 1.78;
  const ENGINE_Y = -0.12;
  for (const s of [-1, 1]) {
    const eng = new Group();
    eng.position.set(s * ENGINE_X, ENGINE_Y, 0);
    exterior.add(eng);
    add(nacelleGeo, hull, eng, s < 0 ? 'nacelleL' : 'nacelleR');
    add(nozzleGeo, nozzleMat, eng);
    add(nozzleInnerGeo, dark, eng);
    add(ringGeo, accent, eng);
    const core = add(coreGeo, engineCore, eng);
    core.castShadow = false;
    add(intakeGeo, intakeMat, eng);
    const pylon = add(pylonGeo, dark, exterior);
    pylon.position.set(s * 1.1, ENGINE_Y, 0);
  }

  // ── Sirip ekor kembar (miring keluar) ───────────────────────────────────
  const finShape = new Shape();
  const finPts: [number, number][] = [
    [0, 0],
    [2.5, 2.35],
    [3.35, 2.35],
    [3.95, 0],
  ];
  finShape.moveTo(finPts[0][0], finPts[0][1]);
  for (let i = 1; i < finPts.length; i++) finShape.lineTo(finPts[i][0], finPts[i][1]);
  finShape.closePath();
  const finGeo = new ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 2 });
  finGeo.rotateY(-Math.PI / 2);
  finGeo.translate(0.07, 0, 2.6);
  const finTipGeo = new BoxGeometry(0.2, 0.1, 0.85);
  finTipGeo.translate(0, 2.36, 5.55);
  for (const s of [-1, 1]) {
    const fin = new Group();
    fin.position.set(s * ENGINE_X, ENGINE_Y + 0.72, 0);
    fin.rotation.z = s * -0.3;
    exterior.add(fin);
    add(finGeo, hull, fin);
    add(finTipGeo, accent, fin);
  }

  // ── Anchor ──────────────────────────────────────────────────────────────
  const anchor = (name: ShipAnchor, x: number, y: number, z: number, parent: Object3D = root): Object3D => {
    const o = new Object3D();
    o.name = name;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const anchors: Record<ShipAnchor, Object3D> = {
    engineL: anchor('engineL', -ENGINE_X, ENGINE_Y, NOZZLE_Z),
    engineR: anchor('engineR', ENGINE_X, ENGINE_Y, NOZZLE_Z),
    navL: anchor('navL', -7.68, -0.7, 3.9),
    navR: anchor('navR', 7.68, -0.7, 3.9),
    navTail: anchor('navTail', 0, 0, 0),
    beacon: anchor('beacon', 0, -0.9, 1.2),
    cockpit: anchor('cockpit', 0, 0.95, -3.0),
  };
  // Lampu ekor di ujung sirip kanan (dihitung dari transform sirip).
  anchors.navTail.position.set(ENGINE_X + Math.sin(0.3) * 2.45, ENGINE_Y + 0.72 + Math.cos(0.3) * 2.45, 6.0);

  const cockpitInterior = buildCockpitInterior(geometries, materials);
  root.add(cockpitInterior);

  return {
    root,
    exterior,
    cockpitInterior,
    anchors,
    engineCore,
    nozzleRadius: 0.62,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/** Layar instrumen: tekstur kanvas kecil (dibuat sekali saat model dibangun). */
function instrumentTexture(kind: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#02121a';
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = 'rgba(159,232,255,0.18)';
  g.lineWidth = 1;
  for (let x = 16; x < 256; x += 24) {
    g.beginPath();
    g.moveTo(x, 8);
    g.lineTo(x, 152);
    g.stroke();
  }
  g.strokeStyle = '#2ad4ff';
  g.lineWidth = 3;
  g.beginPath();
  if (kind === 0) {
    // Radar
    g.arc(128, 80, 58, 0, Math.PI * 2);
    g.moveTo(128 + 30, 80);
    g.arc(128, 80, 30, 0, Math.PI * 2);
    g.moveTo(128, 80);
    g.lineTo(128 + 52, 80 - 26);
  } else if (kind === 1) {
    // Grafik
    for (let x = 0; x <= 240; x += 8) {
      const y = 96 - Math.sin(x * 0.05) * 26 - Math.sin(x * 0.13) * 10;
      if (x === 0) g.moveTo(8 + x, y);
      else g.lineTo(8 + x, y);
    }
  } else {
    // Bar status
    for (let i = 0; i < 5; i++) {
      g.rect(20, 18 + i * 26, 60 + ((i * 53) % 150), 12);
    }
  }
  g.stroke();
  g.fillStyle = '#ff8a2a';
  g.fillRect(8, 8, 36, 6);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Interior kokpit untuk model GLB (dibangun di sini, bukan di Blender). */
export function createCockpitInterior(): { group: Group; dispose(): void } {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const group = buildCockpitInterior(geometries, materials);
  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) {
        (m as MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    },
  };
}

/**
 * Interior kokpit sederhana: dasbor gelap dengan tiga layar menyala,
 * pelindung silau, dan dua tiang kanopi yang membingkai pandangan.
 */
function buildCockpitInterior(geometries: BufferGeometry[], materials: Material[]): Group {
  const g = new Group();
  g.name = 'cockpitInterior';
  g.visible = false;
  const shell = new MeshStandardMaterial({ color: 0x0e1116, metalness: 0.4, roughness: 0.62 });
  const trim = new MeshStandardMaterial({ color: 0x2a3038, metalness: 0.7, roughness: 0.35 });
  materials.push(shell, trim);
  const mesh = (geo: BufferGeometry, mat: Material): Mesh => {
    geometries.push(geo);
    const m = new Mesh(geo, mat);
    g.add(m);
    return m;
  };
  // Dasbor & pelindung silau.
  const dash = new BoxGeometry(1.3, 0.5, 0.5);
  dash.translate(0, 0.56, -3.9);
  mesh(dash, shell);
  // Konsol samping menutup sudut bawah pandangan.
  for (const sx of [-1, 1]) {
    const side = new BoxGeometry(0.34, 0.5, 1.5);
    side.translate(sx * 0.8, 0.5, -3.4);
    mesh(side, shell);
    const rail = new BoxGeometry(0.36, 0.03, 1.5);
    rail.translate(sx * 0.8, 0.765, -3.4);
    mesh(rail, trim);
  }
  const hood = new BoxGeometry(1.25, 0.04, 0.42);
  hood.rotateX(0.12);
  hood.translate(0, 0.845, -3.95);
  mesh(hood, trim);
  // Layar instrumen di muka dasbor, sedikit miring ke arah pilot.
  for (let i = 0; i < 3; i++) {
    const tex = instrumentTexture(i);
    const mat = new MeshBasicMaterial({ map: tex, color: new Color(1.4, 1.4, 1.4) });
    materials.push(mat);
    const screen = new PlaneGeometry(0.3, 0.19);
    screen.rotateX(-0.42);
    screen.translate((i - 1) * 0.37, 0.66, -3.645);
    mesh(screen, mat);
  }
  // Tiang kanopi kiri & kanan.
  const strut = (a: Vector3, b: Vector3): void => {
    const len = a.distanceTo(b);
    const geo = new BoxGeometry(0.035, 0.05, len);
    const m = new Matrix4().lookAt(a, b, new Vector3(0, 1, 0));
    geo.applyMatrix4(m.setPosition(a.clone().add(b).multiplyScalar(0.5)));
    mesh(geo, shell);
  };
  strut(new Vector3(-0.6, 0.82, -4.1), new Vector3(-0.42, 1.12, -2.6));
  strut(new Vector3(0.6, 0.82, -4.1), new Vector3(0.42, 1.12, -2.6));
  return g;
}
