// ── Langit prosedural VOID PILOT ──────────────────────────────────────────
// Dirender SEKALI saat loading ke cubemap HDR, lalu dipakai oleh shader
// lensing (latar yang dibelokkan) dan sebagai environment map pesawat.
// Isi: bintang berlapis dengan variasi warna/kecerahan, pita Bima Sakti
// dengan jalur debu gelap, dan 3 awan nebula (biru & ungu).
#import chunks/noise.glsl;
#import chunks/color.glsl;

uniform float uTexelAngle;     // ukuran sudut 1 texel cubemap (radian)
uniform vec3 uGalaxyNormal;    // normal bidang galaksi
uniform vec3 uGalaxyCenter;    // arah pusat galaksi
uniform vec3 uNebulaDir[3];
uniform vec3 uNebulaColor[3];
uniform float uNebulaSize[3];
uniform float uNebulaIntensity;
uniform float uStarIntensity;
uniform float uMilkyWayIntensity;
uniform int uOctaves;

varying vec3 vDir;

// Satu lapis bintang: grid sel 3D pada bola, maksimal 1 bintang per sel.
vec3 starLayer(vec3 dir, float cells, float density, float seed, float bright) {
  vec3 p = dir * cells;
  vec3 cell = floor(p);
  vec3 h = hash33(cell + seed);
  if (h.x > density) return vec3(0.0);
  vec3 center = normalize(cell + 0.2 + 0.6 * hash33(cell + seed + 17.0)) * cells;
  float d = length(p - center);
  // Lebar bintang ~0.7 texel supaya tajam tapi tidak aliasing.
  float sigma = uTexelAngle * cells * 0.75;
  float core = exp(-d * d / (2.0 * sigma * sigma));
  // Jendela supaya cahaya bintang tidak terpotong batas sel (tampak kotak).
  core *= 1.0 - smoothstep(0.12, 0.2, d);
  // Distribusi kecerahan power-law: sedikit bintang sangat terang.
  float mag = pow(h.y, 40.0) * 7.0 + pow(h.y, 8.0) * 0.8 + pow(h.y, 2.0) * 0.12 + 0.015;
  // Kelas spektral: kebanyakan putih-kuning, sedikit biru & merah.
  float tclass = h.z;
  vec3 col = starColor(tclass < 0.08 ? 0.05 : (tclass > 0.85 ? 0.9 : 0.35 + tclass * 0.4));
  return col * core * mag * bright;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 col = vec3(0.0);

  // ── Bima Sakti ────────────────────────────────────────────────────────
  float lat = dot(dir, uGalaxyNormal);
  vec3 gx = normalize(uGalaxyCenter - uGalaxyNormal * dot(uGalaxyCenter, uGalaxyNormal));
  vec3 gy = cross(uGalaxyNormal, gx);
  float lon = atan(dot(dir, gy), dot(dir, gx));
  float toCenter = 0.5 + 0.5 * cos(lon);            // 1 di arah pusat galaksi
  float width = mix(0.075, 0.19, pow(toCenter, 3.0));  // tonjolan (bulge) di pusat
  float band = exp(-lat * lat / (width * width));
  vec3 q = dir * 3.0;
  float cloud = fbm(q * 1.6 + vec3(0.0, 4.0, 0.0), uOctaves);
  float cloudFine = fbm(q * 5.0, uOctaves);
  float knots = fbm(q * 12.0 + 3.0, max(uOctaves - 2, 1));
  // Jalur debu: awan gelap lembut + filamen halus, paling pekat di bidang galaksi.
  float dustSoft = smoothstep(0.45, 0.75, fbm(q * 2.4 + vec3(5.0), uOctaves));
  float dustFil = smoothstep(0.55, 0.9, ridged(q * 4.0 + vec3(2.0), uOctaves));
  float dustMask = clamp(dustSoft * 0.8 + dustFil * 0.5, 0.0, 1.0) * exp(-lat * lat / (width * width * 0.22));
  float mw = band * (0.15 + 0.85 * cloud * cloud) * (0.65 + 0.35 * cloudFine) * (0.75 + 0.6 * pow(knots, 3.0));
  mw *= 1.0 - 0.78 * dustMask;
  vec3 mwCool = vec3(0.5, 0.62, 1.0);
  vec3 mwWarm = vec3(1.0, 0.8, 0.6);
  vec3 mwColor = mix(mwCool, mwWarm, clamp(pow(toCenter, 3.0) * band + (cloudFine - 0.5) * 0.3, 0.0, 1.0));
  col += mwColor * mw * uMilkyWayIntensity * (0.5 + 1.6 * pow(toCenter, 4.0));
  // Debu kemerahan yang memantulkan cahaya di tepi jalur debu.
  col += vec3(0.5, 0.2, 0.1) * dustFil * band * 0.06 * uMilkyWayIntensity * (1.0 - dustSoft);

  // ── Nebula ────────────────────────────────────────────────────────────
  for (int i = 0; i < 3; i++) {
    float c = dot(dir, uNebulaDir[i]);
    float ang = acos(clamp(c, -1.0, 1.0));
    float fall = exp(-pow(ang / uNebulaSize[i], 2.0));
    if (fall < 0.002) continue;
    vec3 w = dir * 4.0 + float(i) * 13.7;
    // Domain warping supaya bentuknya bergelombang alami.
    vec3 warp = vec3(fbm(w, 4), fbm(w + 5.2, 4), fbm(w + 9.1, 4));
    float n = fbm(w * 1.6 + warp * 2.2, uOctaves);
    float fil = ridged(w * 2.6 + warp * 1.5, uOctaves);
    float shape = smoothstep(0.38, 0.85, n) * fall;
    float filaments = pow(fil, 3.0) * fall;
    vec3 tint = uNebulaColor[i];
    col += tint * (shape * 0.55 + filaments * 0.35) * uNebulaIntensity;
    // Inti nebula sedikit lebih putih.
    col += mix(tint, vec3(1.0), 0.5) * pow(shape, 3.0) * 0.12 * uNebulaIntensity;
    // Debu gelap di dalam nebula menelan bintang latar.
    col *= 1.0 - 0.35 * smoothstep(0.55, 0.8, fbm(w * 3.0 + 2.0, 4)) * fall;
  }

  // ── Bintang ───────────────────────────────────────────────────────────
  float starBoost = 1.0 + band * 2.6;
  vec3 stars = vec3(0.0);
  // Ukuran sel (radian) harus beberapa texel supaya bintang tidak menyatu.
  stars += starLayer(dir, 26.0, 0.30, 1.0, 1.0);
  stars += starLayer(dir, 55.0, 0.32, 2.0, 0.45);
  stars += starLayer(dir, 100.0, 0.26 * starBoost, 3.0, 0.22);
  stars += starLayer(dir, 150.0, 0.22 * starBoost, 4.0, 0.12);
  // Bintang di bidang galaksi agak redup oleh debu.
  stars *= 1.0 - 0.6 * dustMask;
  col += stars * uStarIntensity;

  gl_FragColor = vec4(col, 1.0);
}
