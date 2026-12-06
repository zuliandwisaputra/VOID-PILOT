// ── Api mesin: plasma biru (#2AD4FF) dengan inti putih ───────────────────
// Ketebalan volumetrik dipalsukan dari sudut pandang terhadap permukaan
// kerucut (tengah siluet = lebih tebal = lebih terang), ditambah flicker
// noise yang mengalir dan "shock diamonds" (cakram Mach) di dekat nozzle.
#import chunks/noise.glsl;

uniform float uTime;
uniform float uSeed;
uniform float uIntensity;   // daya dorong (0..~2, termasuk boost)
uniform float uCore;        // 1 = kerucut inti putih, 0 = plume luar
uniform vec3 uColorCore;
uniform vec3 uColorEdge;

varying float vT;
varying float vAngle;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vec3 V = normalize(-vViewPos);
  float facing = abs(dot(normalize(vNormalV), V));
  float body = pow(facing, mix(1.4, 2.4, uCore));
  float along = pow(max(1.0 - vT, 0.0), mix(1.35, 2.4, uCore));
  // Pangkal sedikit redup supaya tidak ada garis keras di mulut nozzle.
  along *= smoothstep(0.0, 0.06, vT);

  float n = vnoise(vec3(vAngle * 1.7 + uSeed, vT * 7.0 - uTime * 24.0, uTime * 2.7));
  float n2 = vnoise(vec3(vAngle * 4.0, vT * 18.0 - uTime * 41.0, uSeed));
  float flicker = 0.62 + 0.55 * n + 0.25 * n2;

  float diamonds = 1.0 + (1.0 - uCore) * 0.7 * pow(0.5 + 0.5 * cos(vT * 38.0 - 0.8), 8.0) * (1.0 - smoothstep(0.05, 0.5, vT));

  float a = body * along * flicker * diamonds * uIntensity;
  vec3 col = mix(uColorEdge, uColorCore, clamp(body * (1.0 - vT) * 1.3 + uCore * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(col * a, 1.0);
}
