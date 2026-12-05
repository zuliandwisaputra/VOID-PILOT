// ── KALA: penelusuran sinar Schwarzschild (dipakai layar & environment map) ──
// Persamaan geodesik foton dalam bentuk Kartesius (Rs = 1, h = |x × v| konstan):
//   x'' = -1.5 · h² · x / r⁵
// Di luar bola interaksi defleksi diselesaikan analitik (medan lemah), di
// dalamnya diintegrasikan numerik dengan velocity Verlet langkah adaptif.
#import noise.glsl;
#import color.glsl;

uniform mat3 uBHToWorld;        // rotasi ruang black hole -> ruang dunia (untuk sampel langit)
uniform float uTime;
uniform int uSteps;
uniform float uStepScale;
uniform float uDiskInner;
uniform float uDiskOuter;
uniform float uDiskBrightness;
uniform float uDoppler;
uniform float uDiskSpeed;
uniform int uDiskOctaves;
uniform float uPhotonRing;
uniform float uHaze;
uniform float uLensing;         // 1 = lensing penuh, 0 = garis lurus (debug)

const float NO_HIT = 60000.0;
#define KALA_NO_HIT NO_HIT

// Belokkan arah sinar ke pusat massa sebesar `angle` (radian).
vec3 bendToward(vec3 dir, vec3 pos, float angle) {
  vec3 perp = pos - dir * dot(pos, dir);
  float l = length(perp);
  if (l < 1e-5) return dir;
  vec3 toCenter = -perp / l;
  return normalize(dir * cos(angle) + toCenter * sin(angle));
}

// Defleksi medan lemah sepanjang garis lurus dari parameter ψ1 ke ψ2 (s = sin ψ).
// Hukum gaya geodesik ∝ 1/r⁵ memberi profil 1.5·(s − s³/3)/b; totalnya dari
// −∞ ke +∞ = 2Rs/b (defleksi Einstein). Profil yang sama dengan integrasi
// numerik membuat batas bola integrasi tidak terlihat.
float deflectionProfile(float s) {
  return s - s * s * s / 3.0;
}
float weakDeflection(float b, float sin1, float sin2) {
  return uLensing * 1.5 * (deflectionProfile(sin2) - deflectionProfile(sin1)) / max(b, 1e-3);
}

// Pola noise piringan pada (r, φ). Struktur memanjang searah orbit.
float diskPattern(float r, float phi, int octaves) {
  vec3 q = vec3(r * 2.2, cos(phi) * 3.0, sin(phi) * 3.0);
  float n = fbm(q, octaves);
  // Gumpalan plasma yang tertarik memanjang searah orbit (geser diferensial).
  float clumps = fbm(vec3(r * 6.5, cos(phi) * 9.0, sin(phi) * 9.0) + n * 1.6, octaves);
  float streak = fbm(vec3(r * 14.0, cos(phi) * 1.4, sin(phi) * 1.4) + 7.0, max(octaves - 2, 1));
  // Cincin-cincin halus (ringlet) yang ikut terganggu noise.
  float rings = 0.5 + 0.5 * sin(r * 9.0 + n * 7.0);
  float v = n * 0.55 + clumps * 0.6 + streak * 0.35 + rings * 0.14 - 0.34;
  return clamp(v * 1.4, 0.0, 1.0);
}

// Suhu ternormalisasi piringan (profil Shakura–Sunyaev yang dilunakkan agar tepi dalam tetap terang).
float diskTemperature(float r) {
  float x = uDiskInner / r;
  float ss = pow(x, 0.75) * pow(max(1.0 - sqrt(x * 0.92), 0.0), 0.25) / 0.52;
  return mix(ss, pow(x, 0.62), 0.55);
}

// Warna & opasitas piringan di titik potong `p` (bidang y = 0), sinar datang dengan arah `rayDir`.
vec4 shadeDisk(vec3 p, vec3 rayDir) {
  float r = length(p.xz);
  float x = (r - uDiskInner) / (uDiskOuter - uDiskInner);
  float phi = atan(p.z, p.x);

  // Rotasi Kepler: bagian dalam berputar lebih cepat. Dua fase noise yang
  // di-crossfade mencegah pola "tergulung" tanpa batas seiring waktu.
  float omega = uDiskSpeed * 0.9 * pow(r, -1.5);
  const float PERIOD = 40.0;
  float t1 = mod(uTime, PERIOD);
  float t2 = mod(uTime + PERIOD * 0.5, PERIOD);
  float w1 = abs(t1 / PERIOD * 2.0 - 1.0);
  float n = mix(diskPattern(r, phi - omega * t2 * 6.0, uDiskOctaves), diskPattern(r, phi - omega * t1 * 6.0 + 2.1, uDiskOctaves), w1);

  // Doppler beaming: materi bergerak melingkar; sisi yang mendekati pengamat lebih terang & lebih biru.
  vec3 vOrbit = normalize(vec3(-p.z, 0.0, p.x));
  float beta = clamp(sqrt(0.5 / max(r - 1.0, 0.1)), 0.0, 0.86);
  float gamma = inversesqrt(1.0 - beta * beta);
  float cosTheta = dot(vOrbit, -rayDir);
  float doppler = 1.0 / (gamma * (1.0 - beta * cosTheta));
  // Redshift gravitasi: foton kehilangan energi saat memanjat keluar dari sumur gravitasi.
  float gravShift = sqrt(max(1.0 - 1.0 / r, 0.0));
  float g = mix(1.0, doppler * gravShift / 0.82, uDoppler);

  float temp = diskTemperature(r);
  float tObs = temp * clamp(g, 0.25, 2.2);
  vec3 col = diskPalette(tObs * 0.95);
  float intensity = pow(clamp(g, 0.05, 3.0), 3.0) * (0.06 + 1.5 * pow(temp, 2.6));

  float inner = smoothstep(0.0, 0.025, x);
  float outer = 1.0 - smoothstep(0.45, 1.0, x);
  float alpha = clamp(inner * outer * (0.08 + 1.35 * n), 0.0, 1.0);
  // Tepi dalam yang sangat panas: sedikit lebih padat & terang.
  alpha = max(alpha, inner * (1.0 - smoothstep(0.0, 0.08, x)) * 0.85);
  vec3 emission = col * intensity * (0.25 + 1.5 * n * n + 0.3 * n) * uDiskBrightness;
  return vec4(emission, alpha);
}

struct KalaHit {
  vec3 light;   // cahaya piringan + photon ring + kabut (HDR linear)
  float dist;   // jarak tempuh sampai benda pertama (Rs), KALA_NO_HIT jika lolos
  vec3 skyDir;  // arah akhir sinar di ruang dunia (sampel langit)
  float skyVis; // visibilitas langit 0..1
};

// Telusuri sinar dari `pos` (ruang black hole, satuan Rs) searah `dir` (ternormalisasi).
KalaHit traceKala(vec3 pos, vec3 dir) {
  float rCam = length(pos);
  float rInt = max(uDiskOuter * 1.3, 4.0);
  float travel = 0.0;
  float hitDist = NO_HIT;
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  bool absorbed = false;
  float ring = 0.0;

  // Pengamat diam di jarak r melihat arah sinar dengan aberasi gravitasi:
  // komponen tangensial diperbesar 1/√(1 − Rs/r). Kecepatan awal ini memberi
  // parameter impak b = r·sinψ/√(1 − Rs/r) dan energi orbit yang tepat, jadi
  // bayangan tampak lebih besar dekat KALA dan di dalam bola foton langit
  // menyempit menjadi jendela cahaya di belakang.
  vec3 rhat = pos / rCam;
  float vr = dot(dir, rhat);
  float kAb = mix(1.0, inversesqrt(max(1.0 - 1.0 / max(rCam, 1.0001), 1e-4)), uLensing);
  vec3 vel0 = rhat * vr + (dir - rhat * vr) * kAb;
  dir = normalize(vel0);

  vec3 hv = cross(pos, vel0);
  float b0 = length(hv);

  // ── Daerah luar (medan lemah) diselesaikan secara analitik ─────────────
  bool integrate = true;
  if (rCam > rInt) {
    float tc = dot(pos, dir);
    float disc = tc * tc - (rCam * rCam - rInt * rInt);
    float sinCam = tc / rCam;
    if (disc <= 0.0 || (-tc - sqrt(disc)) < 0.0) {
      // Tidak masuk bola interaksi: cukup belokkan arah sampai tak hingga.
      dir = bendToward(dir, pos, weakDeflection(b0, sinCam, 1.0));
      integrate = false;
    } else {
      float tEntry = -tc - sqrt(disc);
      pos += dir * tEntry;
      travel += tEntry;
      float sinEntry = dot(pos, dir) / rInt;
      dir = bendToward(dir, pos, weakDeflection(b0, sinCam, sinEntry));
    }
  }

  // ── Integrasi numerik lintasan foton (velocity Verlet, langkah adaptif) ─
  if (integrate) {
    // Di dalam bola interaksi sejak awal: pakai kecepatan awal teraberasi (tak dinormalisasi).
    vec3 vel = rCam > rInt ? dir : vel0;
    vec3 h = cross(pos, vel);
    float h2 = dot(h, h) * uLensing;
    float r = length(pos);
    vec3 acc = -1.5 * h2 * pos / pow(r, 5.0);
    for (int i = 0; i < 1024; i++) {
      if (i >= uSteps) break;
      r = length(pos);
      if (r < 1.0) {
        absorbed = true;
        if (hitDist == NO_HIT) hitDist = travel;
        break;
      }
      float radial = dot(pos, vel);
      if (r > rInt && radial > 0.0) break; // lolos ke luar

      float speed = length(vel);
      float ds = uStepScale * r * clamp(r - 0.85, 0.35, 1.0);
      ds = min(ds, max(r - 0.98, 0.02) * 0.9 + 0.02);
      float dt = ds / speed;

      vec3 prev = pos;
      vel += acc * (0.5 * dt);
      pos += vel * dt;
      r = length(pos);
      acc = -1.5 * h2 * pos / pow(max(r, 0.5), 5.0);
      vel += acc * (0.5 * dt);
      travel += ds;

      // Photon ring: foton yang mengitari bola foton (r = 1.5 Rs) menumpuk cahaya tipis.
      // Hanya sinar yang hampir menyinggung (gerak tangensial) yang dihitung,
      // supaya sinar yang jatuh lurus ke lubang tidak membuat bayangan abu-abu.
      float pr = (r - 1.5) * 9.0;
      float tangential = 1.0 - abs(dot(pos, vel)) / (r * length(vel));
      ring += exp(-pr * pr) * ds * pow(tangential, 6.0);

      // Kabut tipis di atas/bawah piringan supaya tidak terlihat datar.
      float rr = length(pos.xz);
      if (uHaze > 0.0 && rr > uDiskInner * 0.9 && rr < uDiskOuter) {
        float hh = 0.05 + 0.06 * rr;
        float dens = exp(-pos.y * pos.y / (hh * hh)) * smoothstep(uDiskInner * 0.9, uDiskInner * 1.3, rr) * (1.0 - smoothstep(uDiskOuter * 0.5, uDiskOuter, rr));
        float tt = diskTemperature(max(rr, uDiskInner));
        col += (1.0 - alpha) * diskPalette(tt * 0.9) * dens * ds * uHaze * (0.015 + 0.16 * tt * tt) * uDiskBrightness;
      }

      // Perpotongan dengan bidang piringan (y berganti tanda).
      if (prev.y * pos.y < 0.0) {
        float f = prev.y / (prev.y - pos.y);
        vec3 hit = mix(prev, pos, f);
        float rh = length(hit.xz);
        if (rh > uDiskInner && rh < uDiskOuter) {
          vec4 d = shadeDisk(hit, normalize(vel));
          col += (1.0 - alpha) * d.rgb * d.a;
          alpha += (1.0 - alpha) * d.a;
          if (hitDist == NO_HIT && alpha > 0.55) hitDist = travel - ds * (1.0 - f);
          if (alpha > 0.985) break;
        }
      }
    }
    if (!absorbed && r < 1.6 && dot(pos, vel) < 0.0) {
      // Langkah habis saat masih jatuh ke dalam: anggap terserap.
      absorbed = true;
      if (hitDist == NO_HIT) hitDist = travel;
    }
    // Sisa defleksi dari titik keluar sampai tak hingga.
    vec3 vn = normalize(vel);
    float bOut = length(cross(pos, vn));
    dir = bendToward(vn, pos, weakDeflection(bOut, dot(pos, vn) / length(pos), 1.0));
  }

  float skyVis = absorbed ? 0.0 : (1.0 - alpha);
  // Sinar yang akhirnya tertelan hanya menyumbang sedikit photon ring → bayangan tetap pekat.
  if (absorbed) ring *= 0.12;

  // Photon ring: hangat keputihan, sangat terang tapi tipis.
  col += vec3(1.0, 0.86, 0.66) * ring * uPhotonRing * 0.9;

  return KalaHit(col, hitDist, uBHToWorld * dir, skyVis);
}
