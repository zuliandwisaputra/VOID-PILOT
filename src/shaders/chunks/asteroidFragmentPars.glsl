// ── Material batu asteroid: tekstur triplanar di ruang objek ────────────────
// Dua skala: makro (ikut bentuk batu) + detail (per meter dunia) supaya batu
// besar tetap tajam dari dekat dan pola tidak terlihat berulang.
uniform sampler2D uRockAlbedo;
uniform sampler2D uRockNormal;
uniform float uRockScale;
uniform float uRockDetail;
uniform vec3 uHeatColor;
varying vec3 vRockPos;
varying vec3 vRockNormal;
varying vec3 vRockB0;
varying vec3 vRockB1;
varying vec3 vRockB2;
varying float vRockSize;
varying float vRockCavity;
varying float vRockHeat;

vec3 rockBlend(vec3 n) {
  vec3 b = pow(abs(n), vec3(4.0));
  return b / (b.x + b.y + b.z);
}

vec4 rockTri(sampler2D t, vec3 p, vec3 w) {
  return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z;
}

// Normal map triplanar dengan "whiteout blend" (Ben Golus). Hasil di ruang objek.
vec3 rockTriNormal(sampler2D t, vec3 p, vec3 n, vec3 w, out float cavity) {
  vec4 sx = texture2D(t, p.zy);
  vec4 sy = texture2D(t, p.xz);
  vec4 sz = texture2D(t, p.xy);
  cavity = sx.a * w.x + sy.a * w.y + sz.a * w.z;
  vec3 tx = sx.xyz * 2.0 - 1.0;
  vec3 ty = sy.xyz * 2.0 - 1.0;
  vec3 tz = sz.xyz * 2.0 - 1.0;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
  ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
  tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}
