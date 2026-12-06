// ── KALA: black hole Schwarzschild dengan gravitational lensing ──────────
// Setiap piksel menembakkan sinar dari kamera lalu menelusuri lintasan foton
// di sekitar massa (lihat chunks/kala.glsl). Hasilnya: langit & piringan di
// belakang lubang melengkung, sisi belakang piringan muncul di atas & bawah
// lubang, bayangan horizon hitam pekat, photon ring tipis yang terang,
// Doppler beaming & redshift gravitasi.
//
// Output (2 render target / MRT):
//   [0] rgb = cahaya piringan + photon ring + kabut (HDR linear),
//       a   = jarak tempuh sampai benda pertama (satuan Rs), 60000 jika lolos
//             — dipakai untuk menggabungkan lensing dengan objek 3D lewat depth.
//   [1] xyz = arah akhir sinar di ruang dunia (untuk sampel langit),
//       w   = visibilitas langit (0 = tertutup piringan / tertelan horizon).
// Langit di-sample ulang di resolusi penuh saat komposit, jadi bintang tetap
// tajam walaupun pass ini dirender setengah resolusi.
#import chunks/kala.glsl;

uniform mat4 uInvProj;   // invers proyeksi kamera
uniform mat3 uViewToBH;  // rotasi ruang-view -> ruang black hole (termasuk kemiringan piringan)
uniform vec3 uCamPos;    // posisi kamera di ruang black hole (satuan Rs)

varying vec2 vUv;
layout(location = 0) out highp vec4 outLight;
layout(location = 1) out highp vec4 outSky;

void main() {
  vec4 view = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(uViewToBH * normalize(view.xyz / view.w));
  KalaHit hit = traceKala(uCamPos, dir);
  outLight = vec4(hit.light, hit.dist);
  outSky = vec4(hit.skyDir, hit.skyVis);
}
