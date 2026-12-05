// ── Grading dekat horizon (dijalankan di HDR sebelum tone mapping) ───────
// - redshift: spektrum bergeser ke merah saat mendekati horizon
// - whiteout: layar memutih di akhir Fase 3
// - exposure & flash: kilatan saat tabrakan/ledakan
uniform float uRedshift;
uniform float uWhiteout;
uniform float uExposure;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform float uLift;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb * uExposure;
  // Sedikit angkat bayangan dengan biru dingin (oranye panas vs biru dingin).
  c += vec3(0.0006, 0.0011, 0.0024) * uLift;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 shifted = vec3(c.r * 1.12 + l * 0.35, c.g * 0.45 + l * 0.12, c.b * 0.12);
  c = mix(c, shifted, clamp(uRedshift, 0.0, 1.0));
  c += uFlashColor * uFlash;
  // Memutih: cahaya membanjiri layar — bagian terang (dan tengah layar)
  // kelebihan cahaya lebih dulu, lalu semuanya larut menjadi putih.
  float w = clamp(uWhiteout, 0.0, 1.0);
  float centre = 1.0 - smoothstep(0.0, 0.75, length(uv - 0.5));
  float w2 = w * w;
  c *= 1.0 + w2 * (6.0 + 40.0 * centre);
  c += vec3(1.0, 0.97, 0.92) * w2 * 2.4 * centre * centre;
  c = mix(c, vec3(24.0), smoothstep(0.55, 1.0, w));
  outputColor = vec4(c, inputColor.a);
}
