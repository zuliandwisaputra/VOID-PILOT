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
  // Vignette dari tengah ke tepi saat memutih: tengah lebih dulu putih.
  float d = length(uv - 0.5);
  float w = clamp(uWhiteout * 1.6 - d * 0.9, 0.0, 1.0);
  c = mix(c, vec3(24.0), w * w);
  outputColor = vec4(c, inputColor.a);
}
