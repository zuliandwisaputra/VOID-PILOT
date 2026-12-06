import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, type Material, type Texture } from 'three';
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from '../../config/constants';
import { createCockpitInterior, SHIP_ANCHORS, withPanels, type ShipAnchor, type ShipModelParts } from './ShipModel';

/** Lokasi model (ikut `base` Vite supaya jalan di subfolder). */
export const SHIP_MODEL_URL = `${import.meta.env.BASE_URL}models/ship.glb`;

/** Radius dalam mulut nozzle model Blender (meter) — untuk ukuran api. */
const NOZZLE_RADIUS = 0.68;

/**
 * Penyesuaian material dari Blender untuk renderer game. Nama material
 * ditetapkan di tools/blender/build_ship.py.
 */
interface MaterialTweak {
  /** Garis panel prosedural (ukuran panel dalam meter, kedalaman). */
  panels?: [number, number, number];
  envMapIntensity?: number;
  aoMapIntensity?: number;
}
const TWEAKS: Record<string, MaterialTweak> = {
  Hull: { panels: [1.6, 0.85, 1], envMapIntensity: 1.4, aoMapIntensity: 0.9 },
  HullMid: { panels: [0.9, 0.6, 0.9], envMapIntensity: 1.3, aoMapIntensity: 0.9 },
  HullDark: { panels: [0.9, 0.6, 0.8], envMapIntensity: 1.2, aoMapIntensity: 0.9 },
  Accent: { envMapIntensity: 1.2, aoMapIntensity: 0.8 },
  Glass: { envMapIntensity: 2.2 },
  NozzleMetal: { envMapIntensity: 1.3, aoMapIntensity: 1 },
  Intake: { aoMapIntensity: 1 },
};

/**
 * Muat pesawat VOID PILOT dari GLB (Draco). Struktur hasil sama dengan
 * placeholder: badan luar, interior kokpit, dan anchor efek dari empty Blender.
 */
export async function loadShipModel(url = SHIP_MODEL_URL): Promise<ShipModelParts> {
  // Dekoder Draco (WASM) bawaan three.js — di-bundle Vite sebagai aset ber-hash.
  const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    const gltf = await loader.loadAsync(url);
    return assemble(gltf.scene);
  } finally {
    // Worker dekoder tidak dibutuhkan lagi setelah satu model.
    draco.dispose();
  }
}

function assemble(scene: Group): ShipModelParts {
  const root = new Group();
  root.name = 'ship-gltf';
  const exterior = new Group();
  exterior.name = 'exterior';
  root.add(exterior);

  // Anchor: empty bernama sama dengan SHIP_ANCHORS.
  const anchors = {} as Record<ShipAnchor, Object3D>;
  for (const name of SHIP_ANCHORS) {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error(`Model pesawat tidak punya empty "${name}"`);
    const a = new Object3D();
    a.name = name;
    a.position.copy(node.position);
    a.quaternion.copy(node.quaternion);
    anchors[name] = a;
  }
  // Inti nozzle: warna dinaikkan sesuai daya dorong (sama dengan placeholder).
  const engineCore = new MeshBasicMaterial({ color: new Color(PALETTE.engine).multiplyScalar(4), toneMapped: false });

  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  const tuned = new Map<Material, Material>();
  const meshes: Mesh[] = [];
  scene.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  for (const mesh of meshes) {
    const src = mesh.material as MeshStandardMaterial;
    let mat: Material;
    if (src.name === 'EngineCore') {
      mat = engineCore;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    } else {
      mat = tuned.get(src) ?? tune(src);
      tuned.set(src, mat);
      const emissiveOnly = src.name.startsWith('Nav') || src.name === 'Glow';
      mesh.castShadow = !emissiveOnly;
      mesh.receiveShadow = !emissiveOnly;
    }
    mesh.material = mat;
    materials.add(mat);
    const std = mat as MeshStandardMaterial;
    for (const t of [std.map, std.aoMap, std.normalMap, std.emissiveMap, std.roughnessMap, std.metalnessMap]) if (t) textures.add(t);
    // Pindahkan dengan transform dunia (scene GLB sudah dalam satuan game).
    mesh.updateWorldMatrix(true, false);
    mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    exterior.add(mesh);
  }
  for (const name of SHIP_ANCHORS) root.add(anchors[name]);

  const cockpit = createCockpitInterior();
  root.add(cockpit.group);

  return {
    root,
    exterior,
    cockpitInterior: cockpit.group,
    anchors,
    engineCore,
    nozzleRadius: NOZZLE_RADIUS,
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      cockpit.dispose();
    },
  };
}

/** Terapkan penyesuaian TWEAKS ke material GLB. */
function tune(src: MeshStandardMaterial): Material {
  const t = TWEAKS[src.name];
  if (!t) return src;
  if (t.envMapIntensity !== undefined) src.envMapIntensity = t.envMapIntensity;
  if (t.aoMapIntensity !== undefined && src.aoMap) src.aoMapIntensity = t.aoMapIntensity;
  if (t.panels) withPanels(src, [t.panels[0], t.panels[1]], t.panels[2]);
  return src;
}
