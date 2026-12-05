// ── Percikan / serpihan ledakan (dievaluasi di GPU) ──────────────────────
// Sama seperti jejak mesin: CPU hanya menulis partikel baru (ring buffer).
uniform float uTime;
uniform float uPixelScale;
uniform float uMaxSize;

attribute vec4 aSpawn;   // xyz = posisi lahir, w = waktu lahir
attribute vec4 aVel;     // xyz = kecepatan (m/s), w = umur (s)
attribute vec4 aColor;   // rgb = warna panas (HDR), a = ukuran (m)
attribute float aDrag;   // hambatan (1/s)

varying float vLife;
varying vec3 vColor;

void main() {
  float age = uTime - aSpawn.w;
  float life = age / max(aVel.w, 1e-3);
  vLife = life;
  vColor = aColor.rgb;
  if (life < 0.0 || life > 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float k = max(aDrag, 1e-3);
  float travel = (1.0 - exp(-age * k)) / k;
  vec3 p = aSpawn.xyz + aVel.xyz * travel;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = aColor.a * mix(1.0, 0.35, life);
  gl_PointSize = clamp(size * uPixelScale / max(-mv.z, 0.1), 0.0, uMaxSize);
}
