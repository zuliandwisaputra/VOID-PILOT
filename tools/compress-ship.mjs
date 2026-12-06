// Kompres model pesawat hasil Blender (GLB mentah) dengan Draco → public/models/ship.glb.
//
// Pemakaian:
//   npm run ship                       (input default: tools/blender/out/ship_raw.glb)
//   npm run ship -- path/ke/model.glb  (input lain)
//
// Langkah: buang atribut warna vertex yang tidak dipakai (hanya material
// NozzleMetal memakai COLOR_0), hapus data duplikat/tak terpakai, lalu
// kompres geometri dengan Draco (edgebreaker).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, draco, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const input = resolve(process.argv[2] ?? 'tools/blender/out/ship_raw.glb');
const output = resolve('public/models/ship.glb');

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });

const doc = await io.read(input);
const root = doc.getRoot();

let stripped = 0;
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial()?.getName() ?? '';
    if (mat !== 'NozzleMetal' && prim.getAttribute('COLOR_0')) {
      prim.setAttribute('COLOR_0', null);
      stripped++;
    }
  }
}

await doc.transform(
  dedup(),
  prune({ keepLeaves: true }),
  draco({ method: 'edgebreaker', encodeSpeed: 0, decodeSpeed: 5, quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 }),
);

mkdirSync(dirname(output), { recursive: true });
await io.write(output, doc);

let tris = 0;
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) tris += (prim.getIndices()?.getCount() ?? 0) / 3;
}
const kb = (p) => (statSync(p).size / 1024).toFixed(0);
console.log(`COLOR_0 dibuang dari ${stripped} primitive`);
console.log(`Segitiga: ${tris} · material: ${root.listMaterials().length} · tekstur: ${root.listTextures().length}`);
console.log(`${input} (${kb(input)} KB) → ${output} (${kb(output)} KB)`);
