// ── Tekstur batu asteroid prosedural (di-bake sekali saat loading) ─────────
// Semua noise periodik (lattice di-mod periode) → tekstur bisa diulang tanpa
// sambungan. uMode 0: albedo (rgb) + roughness (a). uMode 1: normal (rgb) +
// cavity/AO (a). Normal dihitung dari medan tinggi yang sama (beda pusat).
#import chunks/noise.glsl;

uniform float uMode;
uniform float uTexel;
uniform float uNormalStrength;
varying vec2 vUv;

float pnoise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(mod(i, period));
  float b = hash12(mod(i + vec2(1.0, 0.0), period));
  float c = hash12(mod(i + vec2(0.0, 1.0), period));
  float d = hash12(mod(i + vec2(1.0, 1.0), period));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float pfbm(vec2 uv, float period, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 7; i++) {
    if (i >= octaves) break;
    sum += amp * pnoise(uv * period + float(i) * 13.7, period);
    norm += amp;
    period *= 2.0;
    amp *= 0.5;
  }
  return sum / norm;
}

float pridged(vec2 uv, float period, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 7; i++) {
    if (i >= octaves) break;
    float n = 1.0 - abs(pnoise(uv * period + float(i) * 5.3, period) * 2.0 - 1.0);
    sum += amp * n * n;
    norm += amp;
    period *= 2.0;
    amp *= 0.5;
  }
  return sum / norm;
}

// Worley periodik: x = jarak sel terdekat, y = id acak sel itu.
vec2 pworley(vec2 uv, float period) {
  vec2 p = uv * period;
  vec2 i = floor(p);
  vec2 f = fract(p);
  float best = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 c = mod(i + g, period);
      vec2 o = vec2(hash12(c + 0.37), hash12(c + 17.31));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < best) {
        best = d;
        id = hash12(c + 5.13);
      }
    }
  }
  return vec2(sqrt(best), id);
}

// Jarak ke tepi sel Worley (F2 − F1): jaringan retakan poligonal bersudut.
float pworleyEdge(vec2 uv, float period) {
  vec2 p = uv * period;
  vec2 i = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 c = mod(i + g, period);
      vec2 o = vec2(hash12(c + 0.71), hash12(c + 9.13));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return sqrt(f2) - sqrt(f1);
}

struct Rock {
  float h;
  float crack;
  float pit;
  float broad;
  float grain;
};

Rock rock(vec2 uv) {
  Rock r;
  r.broad = pfbm(uv, 3.0, 5);
  float rid = pridged(uv + 0.37, 4.0, 5);
  // Kawah mikro: hanya sebagian sel Worley yang berlubang.
  vec2 w = pworley(uv, 7.0);
  float pitA = smoothstep(0.22 + 0.22 * w.y, 0.0, w.x) * step(0.42, w.y);
  vec2 w2 = pworley(uv + 0.5, 19.0);
  float pitB = smoothstep(0.32, 0.0, w2.x) * step(0.55, w2.y);
  r.pit = max(pitA, pitB * 0.7);
  // Retakan: tepi sel Worley (bersudut) yang dibengkokkan sedikit oleh noise,
  // hanya muncul di sebagian permukaan (mask) supaya tidak seperti ubin.
  vec2 warp = vec2(pfbm(uv + 1.7, 6.0, 3), pfbm(uv + 4.2, 6.0, 3)) - 0.5;
  float e1 = pworleyEdge(uv + warp * 0.05, 5.0);
  float e2 = pworleyEdge(uv + warp * 0.03 + 0.33, 13.0);
  // Retakan besar hanya di sebagian kecil permukaan; retakan halus samar & putus-putus.
  float mask1 = smoothstep(0.6, 0.7, pfbm(uv + 8.8, 2.0, 2));
  float mask2 = smoothstep(0.55, 0.68, pfbm(uv + 2.6, 4.0, 2));
  r.crack = max((1.0 - smoothstep(0.0, 0.035, e1)) * mask1, (1.0 - smoothstep(0.0, 0.03, e2)) * 0.45 * mask2);
  r.grain = pfbm(uv, 64.0, 3);
  // Bibir kawah sedikit menonjol.
  float rim = smoothstep(0.5, 0.26, abs(w.x - (0.24 + 0.22 * w.y))) * step(0.42, w.y) * 0.25;
  r.h = r.broad * 0.5 + rid * 0.28 - pitA * 0.3 - pitB * 0.14 + rim * 0.12 - r.crack * 0.1 + r.grain * 0.07;
  return r;
}

void main() {
  vec2 uv = vUv;
  Rock r = rock(uv);
  if (uMode < 0.5) {
    float m1 = pfbm(uv + 3.3, 2.0, 4);
    float m2 = pfbm(uv + 7.1, 6.0, 4);
    vec3 basalt = vec3(0.05, 0.047, 0.044);
    vec3 grey = vec3(0.15, 0.142, 0.132);
    vec3 brown = vec3(0.19, 0.135, 0.095);
    vec3 dust = vec3(0.27, 0.24, 0.205);
    vec3 col = mix(basalt, grey, smoothstep(0.32, 0.68, m1));
    col = mix(col, brown, smoothstep(0.5, 0.78, m2) * 0.65);
    col = mix(col, dust, smoothstep(0.52, 0.74, r.broad) * 0.45);
    col *= 0.82 + 0.36 * r.grain;
    col *= mix(1.0, 0.58, r.crack);
    col *= mix(1.0, 0.72, r.pit);
    // Bintik mineral terang (olivin / logam).
    float sp = step(0.996, hash12(floor(uv * 512.0) + 0.5));
    col = mix(col, vec3(0.3, 0.29, 0.26), sp * 0.7);
    float rough = clamp(0.8 + 0.12 * m2 - 0.1 * r.broad - sp * 0.45 + r.crack * 0.08, 0.35, 0.98);
    gl_FragColor = vec4(col, rough);
  } else {
    float e = uTexel;
    float hx1 = rock(uv + vec2(e, 0.0)).h;
    float hx0 = rock(uv - vec2(e, 0.0)).h;
    float hy1 = rock(uv + vec2(0.0, e)).h;
    float hy0 = rock(uv - vec2(0.0, e)).h;
    vec2 grad = vec2(hx1 - hx0, hy1 - hy0) / (2.0 * e);
    vec3 n = normalize(vec3(-grad * uNormalStrength, 1.0));
    float cavity = clamp(1.0 - r.pit * 0.55 - r.crack * 0.6 + (r.broad - 0.5) * 0.25, 0.2, 1.0);
    gl_FragColor = vec4(n * 0.5 + 0.5, cavity);
  }
}
