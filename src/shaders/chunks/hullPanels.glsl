// ── Panel badan pesawat (placeholder) ────────────────────────────────────
// Garis sambungan panel & variasi kekasaran per panel, diproyeksikan dari
// ruang objek menurut sumbu normal yang dominan (proyeksi kotak). Membuat
// logam terlihat seperti lempengan yang dirakit, bukan plastik mulus.
uniform vec2 uPanelSize;      // ukuran panel (meter)
uniform float uPanelGroove;   // kedalaman visual garis 0..1
varying vec3 vHullPos;
varying vec3 vHullNormal;

float hullHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// x = masker garis (1 = celah), y = variasi acak per panel 0..1
vec2 hullPanels(vec3 p, vec3 n) {
  vec3 an = abs(n);
  vec2 uv = an.y > an.x && an.y > an.z ? p.xz : (an.x > an.z ? p.zy : p.xy);
  vec2 g = uv / uPanelSize;
  g.x += mod(floor(g.y), 2.0) * 0.5;   // susunan panel selang-seling
  vec2 f = fract(g);
  vec2 d = min(f, 1.0 - f) * uPanelSize; // jarak ke tepi panel (meter)
  vec2 w = fwidth(uv) * 0.75 + 1e-4;
  const float HALF = 0.012;              // setengah lebar celah: 1,2 cm
  float gx = 1.0 - smoothstep(HALF - w.x, HALF + w.x, d.x);
  float gy = 1.0 - smoothstep(HALF - w.y, HALF + w.y, d.y);
  float groove = max(gx, gy);
  // Hilangkan garis yang lebih kecil dari piksel (anti-aliasing jarak jauh).
  groove *= 1.0 - smoothstep(0.02, 0.06, max(w.x, w.y));
  return vec2(groove * uPanelGroove, hullHash(floor(g)));
}
