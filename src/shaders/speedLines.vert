// ── Garis kecepatan saat boost ──────────────────────────────────────────
// Setiap garis = 2 vertex dengan posisi dasar sama; vertex ekor digeser
// berlawanan arah kecepatan. Kotak wrap-around seperti debu.
uniform vec3 uOffset;
uniform float uBox;
uniform vec3 uVelDir;      // arah kecepatan (dunia)
uniform float uLength;
attribute vec3 aPos;
attribute float aEnd;      // 0 = kepala, 1 = ekor
varying float vFade;
varying float vEnd;
void main() {
  vec3 p = mod(aPos - uOffset, uBox) - uBox * 0.5;
  // Hanya garis di "tabung" sekitar jalur pesawat, tidak tepat di depan kamera.
  vec3 side = p - uVelDir * dot(p, uVelDir);
  float radial = length(side);
  vFade = smoothstep(3.0, 9.0, radial) * (1.0 - smoothstep(uBox * 0.25, uBox * 0.45, length(p)));
  p -= uVelDir * uLength * aEnd;
  vEnd = aEnd;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
