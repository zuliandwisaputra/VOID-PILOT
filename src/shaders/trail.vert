// ── Jejak partikel mesin (dievaluasi di GPU) ────────────────────────────
// Setiap partikel hanya menyimpan data lahir (posisi, kecepatan, waktu).
// Posisi saat ini = posisi lahir + kecepatan · umur, sehingga CPU hanya
// menulis partikel baru tiap frame.
uniform float uTime;
uniform float uPixelScale;   // tinggi buffer / (2·tan(fov/2))
uniform float uMaxSize;

attribute vec4 aSpawn;   // xyz = posisi lahir (dunia), w = waktu lahir
attribute vec4 aVel;     // xyz = kecepatan (m/s), w = umur maksimum (s)
attribute float aSeed;

varying float vLife;
varying float vSeed;

void main() {
  float age = uTime - aSpawn.w;
  float life = age / max(aVel.w, 1e-3);
  vLife = life;
  vSeed = aSeed;
  if (life < 0.0 || life > 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  // Partikel melambat sedikit (hambatan plasma) dan mengembang.
  float drag = (1.0 - exp(-age * 1.6)) / 1.6;
  vec3 p = aSpawn.xyz + aVel.xyz * mix(age, drag, 0.35);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = mix(0.1, 0.42, sqrt(life)) * (0.6 + aSeed * 0.8);
  gl_PointSize = clamp(size * uPixelScale / max(-mv.z, 0.1), 0.0, uMaxSize);
}
