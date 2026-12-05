// ── Warna: palet PRD dalam ruang linear + suhu bintang ───────────────────
// Hex sRGB dari PRD dikonversi ke linear (render HDR bekerja di linear).
const vec3 PAL_DISK_CORE = vec3(1.0, 0.8148, 0.5520);   // #FFE9C4
const vec3 PAL_DISK_MAIN = vec3(1.0, 0.2541, 0.0232);   // #FF8A2A
const vec3 PAL_DISK_EDGE = vec3(0.4793, 0.0319, 0.0040); // #B8320D
const vec3 PAL_NEBULA_BLUE = vec3(0.0232, 0.1470, 1.0);  // #2A6BFF
const vec3 PAL_NEBULA_PURPLE = vec3(0.1981, 0.0497, 0.7758); // #7B3FE4

// Warna bintang dari "suhu" 0 (merah) .. 1 (biru-putih).
vec3 starColor(float t) {
  vec3 red = vec3(1.0, 0.42, 0.18);
  vec3 yellow = vec3(1.0, 0.82, 0.58);
  vec3 white = vec3(1.0, 0.97, 0.94);
  vec3 blue = vec3(0.62, 0.74, 1.0);
  if (t < 0.33) return mix(red, yellow, t / 0.33);
  if (t < 0.66) return mix(yellow, white, (t - 0.33) / 0.33);
  return mix(white, blue, (t - 0.66) / 0.34);
}

// Gradasi suhu piringan: 0 = tepi dingin, 1 = inti panas, >1 = biru-putih (blueshift).
vec3 diskPalette(float t) {
  vec3 ember = vec3(0.09, 0.006, 0.0);
  if (t < 0.25) return mix(ember, PAL_DISK_EDGE, t / 0.25);
  if (t < 0.55) return mix(PAL_DISK_EDGE, PAL_DISK_MAIN, (t - 0.25) / 0.30);
  if (t < 0.9) return mix(PAL_DISK_MAIN, PAL_DISK_CORE, (t - 0.55) / 0.35);
  return mix(PAL_DISK_CORE, vec3(0.92, 0.95, 1.0), clamp((t - 0.9) / 0.6, 0.0, 1.0));
}
