// ── Debu & debris kecil di sekitar kamera ───────────────────────────────
// Partikel hidup di kotak yang "membungkus" kamera (wrap-around), jadi
// jumlahnya tetap walaupun pesawat terbang ribuan meter. Objek ditempatkan
// di posisi kamera (presisi double di CPU), shader hanya bekerja di
// koordinat lokal kecil supaya tidak ada jitter float32.
uniform vec3 uOffset;      // posisi kamera mod ukuran kotak (dihitung di CPU)
uniform float uBox;
uniform float uPixelScale;
uniform vec3 uLightDir;    // arah ke black hole (ruang dunia)

attribute vec3 aPos;       // posisi dasar di [0, uBox)^3
attribute vec2 aSeed;      // x = ukuran, y = jenis (debu/batu)

varying float vAlpha;
varying float vLit;
varying float vKind;

void main() {
  vec3 p = mod(aPos - uOffset, uBox) - uBox * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = length(p);
  float edge = 1.0 - smoothstep(uBox * 0.32, uBox * 0.5, d);
  float size = mix(0.05, 0.22, aSeed.x * aSeed.x);
  float px = size * uPixelScale / max(-mv.z, 0.1);
  // Partikel sub-piksel: kecilkan alfa, bukan ukuran (mencegah kedip).
  vAlpha = edge * clamp(px, 0.0, 1.0) * smoothstep(1.5, 6.0, d);
  gl_PointSize = clamp(px, 1.0, 6.0);
  vKind = aSeed.y;
  // Pencahayaan palsu: sisi yang menghadap KALA lebih terang (tiap butir punya orientasi acak).
  vLit = 0.35 + 0.65 * fract(aSeed.x * 13.7 + aSeed.y * 7.3);
}
