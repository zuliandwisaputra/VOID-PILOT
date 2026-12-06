# VOID PILOT

**Fly into the void. Survive the horizon.**

Game 3D di browser: terbangkan pesawat melewati sabuk asteroid, lawan tarikan gravitasi, lalu terjun ke
event horizon black hole raksasa **KALA**. Visual sinematiknya sekaligus menjadi **VOID BENCH**, benchmark
grafis dengan skor yang bisa dibandingkan antarlaptop.

![Pesawat VOID PILOT di sabuk asteroid dengan black hole KALA di latar belakang](docs/media/hero.jpg)

<sub>Diambil langsung di dalam game dengan photo mode (preset Medium, render ulang 4K).</sub>

![Cuplikan gameplay: terbang dengan boost di sabuk asteroid menuju KALA](docs/media/gameplay.gif)

> **Main sekarang:** _(tempel link Vercel kamu di sini setelah deploy, lihat [Deploy ke Vercel](#deploy-ke-vercel))_

---

## Fitur

- **Black hole yang benar-benar membelokkan cahaya.** Lensing gravitasi dihitung per piksel dengan
  raymarching geodesik foton Schwarzschild: bintang di belakang KALA melengkung, sisi belakang piringan
  akresi tampak di atas dan bawah lubang, photon ring tipis yang terang, Doppler beaming, dan redshift
  gravitasi.
- **Langit prosedural** (bintang, pita Bima Sakti, nebula) yang dirender sekali ke cubemap HDR dan sekaligus
  dipakai sebagai environment map pantulan pesawat.
- **Pesawat dari Blender** (GLB + Draco, material PBR) dengan api mesin, jejak partikel, dan lampu navigasi.
- **Sabuk asteroid instanced**: 5 varian bentuk × 2 LOD, tekstur batu dibuat di GPU, tabrakan nyata.
- **Misi tiga fase**: Sabuk Asteroid → Medan Gravitasi (dilatasi waktu) → Event Horizon (adegan sinematik).
- **Efek dekat horizon**: chromatic aberration, guncangan kamera, redshift, waktu yang "membeku".
- **Audio prosedural** (Web Audio API): dengung ambient, mesin, benturan, alarm. Nadanya turun mengikuti
  dilatasi waktu. Tanpa satu pun file suara.
- **VOID BENCH**: jalur kamera tetap 90 detik, skor deterministik, grafik frametime, riwayat 10 run, dan
  kartu hasil yang bisa disimpan sebagai gambar.
- **5 preset grafis** (Low → Insane) dengan deteksi otomatis saat pertama kali dibuka.
- **Photo mode**: bekukan waktu, terbangkan kamera bebas, simpan screenshot resolusi tinggi (hingga 4K).
- Bahasa Indonesia / English, dukungan gamepad, dan layar kredit lengkap.

## Cara main

### Kontrol

| Aksi                                        | Keyboard + mouse     | Gamepad    |
| ------------------------------------------- | -------------------- | ---------- |
| Arah (pitch / yaw)                          | Gerakkan mouse       | Stik kiri  |
| Gas / rem                                   | W / S                | RT / LT    |
| Roll                                        | A / D                | Stik kanan |
| Boost (memakai energi)                      | Shift                | A          |
| Ganti kamera (belakang, kokpit, sinematik)  | C                    | Y          |
| Jeda                                        | Esc / P              | Start      |
| Photo mode                                  | F (atau dari menu Jeda) | –       |
| Suara nyala / mati                          | M                    | –          |

Klik layar saat terbang untuk mengunci mouse (Pointer Lock). Tekan Esc untuk melepasnya dan menjeda game.

**Di photo mode:** seret mouse untuk memutar kamera, roda mouse untuk zoom, WASD untuk menggeser, Q/E untuk
turun/naik, Shift untuk bergerak lebih cepat, Enter untuk menyimpan screenshot, Esc untuk keluar.

### Misi

Tahun 2187. Kamu pilot terakhir ekspedisi Horizon. Sinyal misterius terdeteksi dari black hole KALA ("kala"
berarti waktu). Kumpulkan sel energi berisi data, lalu kirim semuanya sebelum pesawat melewati event horizon.

1. **Briefing** (±15 detik, Spasi/Enter untuk melewati).
2. **Fase 1: Sabuk Asteroid.** Hindari batu, ambil sel energi (bola cyan bercahaya) untuk data dan energi.
3. **Fase 2: Medan Gravitasi.** Tarikan KALA makin kuat, debris berputar cepat, waktu mulai melambat.
4. **Fase 3: Event Horizon.** Kendali berkurang, cahaya melengkung total, waktu membeku, lalu layar memutih.
5. **Layar hasil**: skor, data terkumpul, waktu tempuh, jarak terdekat, dan statistik FPS.

- **Hull** mulai 100%. Tabrakan mengurangi 10–35% tergantung ukuran batu dan kecepatanmu. Hull 0% = Misi Gagal.
- **Energi** terpakai saat boost dan diisi ulang oleh sel energi.
- **Skor** = data terkumpul × pengali jarak terdekat ke horizon (×1 sampai ×10) + bonus 5.000 tanpa tabrakan.

Tip: indikator jarak di tengah atas HUD memakai skala logaritmik dari 70 Rs ke 1 Rs (Rs = radius Schwarzschild).

## VOID BENCH

Buka **Benchmark** di menu utama. Kamera terbang otomatis di jalur tetap selama 90 detik:

1. **Sabuk asteroid padat** (0–30 dtk)
2. **Mendekati KALA dengan lensing penuh** (30–60 dtk)
3. **Event horizon dengan semua efek maksimum** (60–90 dtk)

Input dimatikan dan seed acak dikunci, jadi setiap run identik. Metriknya: FPS rata-rata, FPS 1% low, FPS
minimum, frametime rata-rata, dan grafik frametime per segmen.

```text
Skor = round((0,7 × FPS rata-rata + 0,3 × FPS 1% low) × 100 × faktor preset)
Faktor: Low 0,5 · Medium 0,75 · High 1,0 · Ultra 1,5 · Insane 2,2
```

![VOID BENCH segmen 2: mendekati KALA dengan lensing penuh](docs/media/bench.jpg)

Setelah run selesai, layar hasil menampilkan skor besar, rincian FPS per segmen, grafik frametime, dan riwayat
10 run terakhir. Tombol **Simpan sebagai gambar** membuat kartu hasil PNG 1600×900 untuk dibagikan.

| Pengaturan            | Low   | Medium     | High          | Ultra        | Insane               |
| --------------------- | ----- | ---------- | ------------- | ------------ | -------------------- |
| Skala resolusi        | 0,6×  | 0,8×       | 1,0×          | 1,0×         | 1,25× (supersampling) |
| Langkah raymarch      | 64    | 128        | 200           | 320          | 512                  |
| Asteroid              | 800   | 2.000      | 5.000         | 10.000       | 25.000               |
| Partikel debris       | 2.000 | 10.000     | 30.000        | 80.000       | 200.000              |
| Bayangan              | Mati  | 1024       | 2048          | 4096         | 4096 + soft shadow   |
| Efek tambahan         | –     | Film grain | + chromatic aberration | + motion blur | Semua, kualitas maksimum |

Saat pertama kali dibuka, game menjalankan kalibrasi 5 detik dan memilih preset tertinggi yang mencapai
60 FPS. Kalibrasi bisa diulang dari **Pengaturan → Deteksi otomatis → Ukur ulang (5 detik)**.

## Persyaratan

- Browser desktop terbaru: **Chrome atau Edge** (disarankan), Firefox juga bisa. WebGL2 wajib.
- Aktifkan *hardware acceleration* di browser. Kalau mati, game menampilkan pesan yang menjelaskannya.
- Laptop/PC. Di ponsel muncul pesan untuk memakai laptop/PC.

## Menjalankan di komputer sendiri

Perlu [Node.js](https://nodejs.org) versi 22.12 atau lebih baru (pilih versi LTS). Buka **Terminal** atau
**PowerShell** di folder proyek, lalu jalankan satu per satu:

```bash
npm install
```

```bash
npm run dev
```

Buka alamat yang muncul (biasanya http://localhost:5173). Tekan `Ctrl + C` di terminal untuk berhenti.

Perintah lain:

```bash
npm run build
```

```bash
npm test
```

`npm run build` mengecek tipe TypeScript lalu membuat versi siap-rilis di folder `dist/`. `npm test`
menjalankan tes Playwright (sekali saja sebelumnya: `npx playwright install chromium`).

Tambahkan `?debug` di URL (atau tekan tombol `` ` ``) untuk panel lil-gui + stats-gl, misalnya untuk
menyetel massa black hole, langkah raymarch, kecerahan, dan kemiringan piringan.

## Deploy ke Vercel

Panduan langkah demi langkah ada di [docs/DEPLOY.md](docs/DEPLOY.md). Singkatnya: gabungkan hasil kerja ke
branch `main` di GitHub, impor repositori di [vercel.com/new](https://vercel.com/new), lalu klik **Deploy**.
Pengaturan build sudah ada di `vercel.json`.

## Tech stack

| Bagian          | Pilihan                                                              |
| --------------- | -------------------------------------------------------------------- |
| Build tool      | [Vite](https://vite.dev) + [vite-plugin-glsl](https://github.com/UstymUkhman/vite-plugin-glsl) |
| Bahasa          | TypeScript, GLSL                                                     |
| Mesin 3D        | [three.js](https://threejs.org) (WebGL2)                             |
| Post-processing | [postprocessing](https://github.com/pmndrs/postprocessing) (pmndrs): bloom, ACES, SMAA, vignette, grain |
| Animasi kamera  | Kode sendiri: jalur kamera = fungsi murni dari waktu (lihat di bawah) |
| Debug           | lil-gui, stats-gl                                                    |
| Aset 3D         | Blender (skrip Python `bpy`) → glTF Transform + Draco                |
| Audio           | Web Audio API (prosedural)                                           |
| Tes             | Playwright                                                           |
| Hosting         | Vercel                                                               |

PRD awalnya menyebut GSAP untuk animasi kamera. Di versi ini GSAP sengaja tidak dipakai: semua gerakan kamera
(sinematik event horizon, jalur VOID BENCH) ditulis sebagai fungsi murni dari waktu `t`. Hasilnya, setiap run
benchmark identik frame demi frame, tidak bergantung pada timeline yang berjalan sendiri, dan bundle jadi lebih
kecil.

## Performa

Diukur di build produksi:

| Ukuran                         | Hasil                                                        |
| ------------------------------ | ------------------------------------------------------------ |
| Total build (`dist/`)          | ± 3,3 MB (target < 25 MB)                                    |
| JavaScript game                | 272 KB (84 KB gzip), three.js dan pustaka lain di chunk terpisah supaya tetap ter-cache saat game di-update |
| Draw call per frame            | Maks. 71 di High, 140 di Insane (target < 300)               |
| Memori                         | Stabil setelah 6× siklus misi + benchmark (tanpa leak geometri/tekstur) |
| Render loop                    | Tanpa alokasi objek baru per frame                           |

## Struktur proyek

```text
src/
  core/        App, loop, renderer, input, pengaturan, API debug (window.__VOID__)
  config/      presets.ts (semua angka kualitas grafis), constants.ts
  shaders/     GLSL: lensing KALA, langit, piringan, asteroid, efek layar
  world/       black hole, langit, pesawat, asteroid, partikel, kamera, post-processing
  gameplay/    misi & fase, gravitasi, tabrakan, skor, finale, photo mode
  benchmark/   jalur VOID BENCH, metrik, grafik frametime, kartu hasil, deteksi preset
  audio/       mesin audio prosedural
  scenes/      loading, menu, game, benchmark
  ui/          layar HTML/CSS (menu, HUD, hasil, pengaturan, kredit, ...)
tools/blender/ skrip pembuat model pesawat
tests/         tes Playwright
docs/          PRD dan media README
```

## Kredit

- **Desain & pengembangan:** Zulian Dwi Saputra, 2026.
- **Model pesawat:** dibuat sendiri di Blender lewat skrip Python (`tools/blender/build_ship.py`).
- **Langit, nebula, black hole, tekstur asteroid, audio:** seluruhnya prosedural, tanpa aset pihak ketiga.
- **Font:** [Orbitron](https://fonts.google.com/specimen/Orbitron) (Matt McInerney) dan
  [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) (JetBrains), keduanya SIL Open Font
  License 1.1, via Fontsource.
- **Pustaka:** three.js (MIT), postprocessing (Zlib), lil-gui (MIT), stats-gl (MIT), Draco (Apache 2.0),
  glTF Transform (MIT).
- **Sains:** lensing mengikuti persamaan geodesik foton Schwarzschild; profil suhu piringan mengikuti
  Shakura–Sunyaev.

Daftar lengkap juga ada di layar **Kredit** di dalam game.
