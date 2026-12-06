// ── KALA untuk environment map ───────────────────────────────────────────
// Dirender ke 6 sisi cubemap di posisi pesawat (CubeCamera + kubus BackSide).
// Setiap texel menelusuri sinar ke arahnya sendiri, lalu langit yang sudah
// dibelokkan di-sample dari cubemap langit. Hasilnya dipakai three.js sebagai
// scene.environment (PMREM) sehingga logam pesawat memantulkan piringan akresi
// yang melengkung, bukan sekadar langit statis.
#import chunks/kala.glsl;

uniform vec3 uCamPos;      // posisi probe di ruang black hole (satuan Rs)
uniform mat3 uWorldToBH;   // rotasi dunia -> ruang black hole
uniform samplerCube uSky;
uniform float uSkyIntensity;

varying vec3 vDir;

void main() {
  vec3 dir = normalize(uWorldToBH * normalize(vDir));
  KalaHit hit = traceKala(uCamPos, dir);
  vec3 sky = texture(uSky, hit.skyDir).rgb * uSkyIntensity * hit.skyVis;
  // Batasi puncak HDR supaya PMREM tidak menghasilkan "kunang-kunang" pada logam kasar.
  vec3 c = hit.light + sky;
  float m = max(c.r, max(c.g, c.b));
  c *= m > 48.0 ? 48.0 / m : 1.0;
  gl_FragColor = vec4(c, 1.0);
}
