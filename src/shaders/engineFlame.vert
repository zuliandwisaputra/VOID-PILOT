// ── Api mesin: kerucut aditif ────────────────────────────────────────────
// Geometri disiapkan dengan z ∈ [0, 1] (0 = mulut nozzle, 1 = ujung api);
// panjang api diatur lewat skala mesh. Ujung api sedikit bergetar.
uniform float uTime;
uniform float uSeed;

varying float vT;
varying float vAngle;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vT = position.z;
  vAngle = atan(position.y, position.x);
  vec3 p = position;
  float wob = sin(uTime * 41.0 + uSeed * 7.0 + p.z * 11.0) * 0.05 + sin(uTime * 23.0 + uSeed) * 0.03;
  p.xy *= 1.0 + wob * p.z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vViewPos = mv.xyz;
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
