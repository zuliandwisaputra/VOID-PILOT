# VOID PILOT — Product Requirements Document

Dec 5, 2026 · @Zulian Dwi Saputra

## Ringkasan

VOID PILOT adalah game 3D di browser: pemain menerbangkan pesawat melewati sabuk asteroid menuju black hole raksasa. Visual sinematiknya sekaligus dipakai sebagai benchmark untuk menguji performa laptop.

| Item           | Detail                                                         |
|----------------|----------------------------------------------------------------|
| Nama           | VOID PILOT                                                     |
| Tagline        | Fly into the void. Survive the horizon.                        |
| Jenis          | Game aksi-eksplorasi 3D + benchmark grafis                     |
| Platform       | Browser desktop (Chrome/Edge terbaru), target utama Windows 11 |
| Teknologi inti | Three.js, Vite, TypeScript, Blender untuk aset                 |
| Durasi main    | 6–10 menit per sesi                                            |
| Pemilik        | Zulian Dwi Saputra                                             |
| Versi PRD      | 1.0                                                            |

### Tujuan

1.  Visual paling megah dan realistis yang bisa dicapai di browser, dengan black hole yang benar-benar membelokkan cahaya.

2.  Alat ukur performa: mode benchmark dengan skor yang bisa dibandingkan antar perangkat.

3.  Karya portofolio yang bisa dibuka siapa saja lewat satu link.

### Di luar cakupan

- Multiplayer, akun, backend, atau database

- Dukungan penuh perangkat mobile (cukup tampilkan pesan "gunakan laptop/PC")

- Banyak level atau cerita panjang

- Fisika 100% akurat secara ilmiah; cukup terasa ilmiah dan meyakinkan

## Visi visual

Setiap frame harus layak dijadikan wallpaper. Ciri khasnya: oranye panas dari black hole melawan biru dingin luar angkasa, dengan skala yang membuat pesawat terasa sangat kecil.

Prototipe konsep di chat mendapat nilai 7/10 dan menjadi titik awal. Target versi akhir: 10/10.

### Pilar visual

- **Skala.** Di fase akhir, black hole "KALA" memenuhi hampir seluruh layar. Pesawat terasa kecil dan rapuh.

- **Cahaya dari satu sumber.** Piringan akresi adalah sumber cahaya utama. Semua objek diterangi oranye dari satu arah, dan sisi sebaliknya gelap pekat.

- **Fisika yang meyakinkan.** Ada pembelokan cahaya (gravitational lensing), sisi piringan yang mendekat tampak lebih terang (Doppler beaming), warna memerah dekat horizon (redshift), dan dunia melambat (time dilation).

- **Sinematik.** Tone mapping ACES, bloom, film grain halus, chromatic aberration dan camera shake yang makin kuat saat mendekati horizon.

- **Sunyi tapi megah.** Audio berupa dengung ambient rendah, bukan musik ramai.

### Palet warna

| Peran                        | Warna    |
|------------------------------|----------|
| Latar angkasa                | \#000000 |
| Inti piringan (paling panas) | \#FFE9C4 |
| Piringan utama               | \#FF8A2A |
| Tepi piringan                | \#B8320D |
| Nebula biru                  | \#2A6BFF |
| Nebula ungu                  | \#7B3FE4 |
| Api mesin pesawat            | \#2AD4FF |
| Teks HUD                     | \#9FE8FF |

### Tipografi

- Judul dan menu: Orbitron (Google Fonts)

- Angka HUD dan data: JetBrains Mono (Google Fonts)

- HUD bergaya hologram: teks cyan dengan glow tipis, sudut panel terpotong, garis tipis

## Gameplay

Satu misi terdiri dari tiga fase: lolos dari sabuk asteroid, bertahan di medan gravitasi, lalu terjun melewati event horizon untuk adegan penutup.

### Premis

Tahun 2187. Kamu adalah pilot terakhir ekspedisi Horizon. Sebuah sinyal misterius terdeteksi dari black hole KALA ("kala" berarti waktu). Misimu: kumpulkan sel energi berisi data sepanjang perjalanan, lalu kirim semuanya sebelum pesawat melewati event horizon.

### Alur satu sesi

1.  **Menu utama** (Main, Benchmark, Pengaturan, Kredit), dengan latar black hole yang berputar pelan

2.  **Briefing**: teks misi yang muncul seperti diketik, sekitar 15 detik, bisa dilewati

3.  **Fase 1, Sabuk Asteroid** (sekitar 3 menit): menghindari asteroid dan mengumpulkan sel energi

4.  **Fase 2, Medan Gravitasi** (sekitar 2 menit): tarikan gravitasi makin kuat, debris berputar cepat, waktu mulai melambat

5.  **Fase 3, Event Horizon** (sekitar 1 menit): kendali berkurang, cahaya melengkung total, waktu seolah membeku, lalu layar memutih

6.  **Layar hasil**: skor, data terkumpul, waktu tempuh, dan statistik FPS

Kalau hull mencapai 0%, pesawat meledak dan muncul layar "Misi Gagal" dengan pilihan Ulangi atau Menu.

![Alur misi VOID PILOT · 3 fase + benchmark](media/alur-misi.png)

alur misi VOID PILOT · 3 fase + benchmark

Dari menu, pemain bisa memulai misi atau langsung menjalankan VOID BENCH. Fase 3 adalah puncak game, dan kegagalan di Fase 1 atau 2 mengembalikan pemain ke briefing.

### Kontrol

Mouse memakai Pointer Lock, jadi kursor terkunci di dalam game.

| Aksi                                       | Keyboard + mouse | Gamepad (P2) |
|--------------------------------------------|------------------|--------------|
| Arah (pitch/yaw)                           | Gerakkan mouse   | Stik kiri    |
| Gas / rem                                  | W / S            | RT / LT      |
| Roll                                       | A / D            | Stik kanan   |
| Boost                                      | Shift            | A            |
| Ganti kamera (belakang, kokpit, sinematik) | C                | Y            |
| Pause                                      | Esc              | Start        |

### Mekanik

- **Hull (nyawa)** mulai dari 100%. Tabrakan dengan asteroid mengurangi 10–35%, tergantung ukuran batu dan kecepatan.

- **Energi** terpakai saat boost. Energi diisi ulang dengan mengambil sel energi (bola cyan bercahaya).

- **Gravitasi** menarik pesawat ke arah black hole dan makin kuat saat jarak makin dekat. Kekuatannya dibatasi supaya game tetap bisa dimainkan.

- **Time dilation**: makin dekat ke horizon, timer misi melambat, audio turun nada, dan partikel bergerak lebih lambat.

- **Skor** = data terkumpul × pengali jarak terdekat ke horizon + bonus kalau tanpa tabrakan.

## Fitur dan prioritas

P0 wajib ada di versi 1.0. P1 yang membuatnya terasa megah. P2 bonus kalau waktu masih ada. Kerjakan berurutan: semua P0 selesai dulu sebelum P1.

| Fitur                                                      | Prioritas | Catatan                                               |
|------------------------------------------------------------|-----------|-------------------------------------------------------|
| Black hole dengan gravitational lensing (raymarching)      | P0        | Bintang dan piringan di belakangnya tampak melengkung |
| Piringan akresi beranimasi + Doppler beaming               | P0        | Shader noise, gradasi suhu                            |
| Langit prosedural: bintang, pita Bima Sakti, nebula        | P0        | Dirender sekali ke cubemap                            |
| Pesawat bisa dikendalikan + kamera follow halus            | P0        | Placeholder dulu, model Blender di P1                 |
| Sabuk asteroid (instancing) + deteksi tabrakan             | P0        | Bounding sphere sederhana                             |
| HUD: hull, energi, kecepatan, jarak, FPS                   | P0        | HTML/CSS overlay                                      |
| Menu utama, pause, layar hasil, Misi Gagal                 | P0        |                                                       |
| Preset grafis Low–Ultra + deteksi otomatis                 | P0        | Lihat bagian preset                                   |
| Mode Benchmark + skor                                      | P0        | VOID BENCH                                            |
| Post-processing: bloom, ACES, SMAA, vignette               | P0        |                                                       |
| Model pesawat detail dari Blender (GLB, PBR)               | P1        | Lewat Blender connector                               |
| Audio: mesin, ambient, tabrakan, alarm                     | P1        | Web Audio API                                         |
| Sel energi + sistem skor                                   | P1        |                                                       |
| Fase 3 sinematik event horizon                             | P1        | Momen puncak game                                     |
| Efek dekat horizon: chromatic aberration, shake, redshift  | P1        |                                                       |
| Riwayat skor benchmark + simpan hasil sebagai gambar       | P1        | localStorage                                          |
| Preset Insane untuk stress test                            | P1        |                                                       |
| Dukungan gamepad                                           | P2        | Gamepad API                                           |
| Renderer WebGPU + jutaan partikel (compute)                | P2        |                                                       |
| Photo mode: jeda, kamera bebas, screenshot resolusi tinggi | P2        |                                                       |
| Pilihan bahasa Indonesia / Inggris                         | P2        |                                                       |

## Spesifikasi visual dan teknis

Setiap elemen dibuat dengan teknik yang kualitasnya bisa diturunkan per preset grafis, supaya laptop lemah tetap lancar dan laptop kuat benar-benar diuji.

### Black hole KALA

- Dirender sebagai full-screen shader pass (GLSL) yang melakukan raymarching sinar kamera melengkung di sekitar massa (pendekatan Schwarzschild).

- Hasilnya: langit dan piringan di belakang black hole tampak melengkung, dan sisi belakang piringan muncul di atas dan bawah lubang.

- Bayangan event horizon hitam pekat, dikelilingi photon ring tipis yang sangat terang.

- Piringan akresi memakai noise prosedural (fbm) yang berputar, lebih cepat di bagian dalam. Gradasi suhu: putih-kuning, oranye, lalu merah di tepi.

- Doppler beaming (sisi yang mendekat lebih terang) dan gravitational redshift di dekat horizon.

- Jumlah langkah raymarch mengikuti preset (64 sampai 512).

- Hasil lensing digabung dengan objek 3D (asteroid, pesawat) memakai depth buffer, supaya objek bisa berada di depan black hole.

- Untuk preset rendah: lensing dirender di setengah resolusi lalu di-upscale.

### Langit

- Bintang prosedural dengan variasi warna dan kecerahan, pita Bima Sakti, dan 2–3 awan nebula berwarna.

- Dirender sekali saat loading ke cubemap HDR, lalu dipakai juga sebagai environment map agar pantulan pada pesawat realistis.

### Pesawat

- Model GLB dari Blender: maksimal 60 ribu segitiga, material PBR (metalness/roughness), emissive untuk lampu dan mesin, dikompres Draco.

- Efek: api mesin (shader + sprite), jejak partikel, lampu navigasi berkedip, panel logam memantulkan environment map.

- Selama model Blender belum siap, pakai placeholder dari bentuk dasar yang rapi.

### Asteroid

- 5 varian bentuk (noise displacement), dirender dengan InstancedMesh.

- Tekstur batu PBR dari Poly Haven atau ambientCG, dengan 2 level LOD.

- Jumlah mengikuti preset grafis.

### Partikel dan efek

- Debris kecil di sekitar pesawat untuk memberi rasa kecepatan, plus speed lines saat boost.

- Ledakan saat kalah: partikel, kilatan cahaya, dan gelombang kejut.

### Post-processing

Memakai library postprocessing (pmndrs): bloom, tone mapping ACES Filmic, SMAA, vignette, film grain halus, chromatic aberration (makin kuat dekat horizon), dan motion blur opsional di preset Ultra ke atas.

### Audio

- Web Audio API: dengung ambient rendah, suara mesin naik-turun mengikuti throttle, benturan, alarm saat hull rendah.

- Nada semua suara turun saat time dilation.

- Sumber suara: Freesound (hanya lisensi CC0/CC-BY) atau dibuat prosedural.

### HUD dan UI

- HTML/CSS overlay di atas canvas, bukan dirender di dalam WebGL.

- Font Orbitron dan JetBrains Mono, warna cyan dengan glow tipis.

- Panel HUD: hull, energi, kecepatan, jarak ke horizon, fase misi, FPS (bisa disembunyikan).

## Preset grafis dan mode benchmark

Ada lima preset grafis. Semua angka disimpan di satu file src/config/presets.ts supaya mudah disetel ulang setelah diuji di laptop.

| Pengaturan               | Low       | Medium     | High                    | Ultra          | Insane                        |
|--------------------------|-----------|------------|-------------------------|----------------|-------------------------------|
| Skala resolusi           | 0,6×      | 0,8×       | 1,0×                    | 1,0×           | 1,25× (supersampling)         |
| Langkah raymarch lensing | 64        | 128        | 200                     | 320            | 512                           |
| Jumlah asteroid          | 800       | 2.000      | 5.000                   | 10.000         | 25.000                        |
| Partikel debris          | 2.000     | 10.000     | 30.000                  | 80.000         | 200.000                       |
| Resolusi bayangan        | Mati      | 1024       | 2048                    | 4096           | 4096 + soft shadow            |
| Bloom                    | Ringan    | Standar    | Standar                 | Penuh          | Penuh, multi-pass             |
| Efek tambahan            | Tidak ada | Film grain | \+ chromatic aberration | \+ motion blur | Semua efek, kualitas maksimum |

**Deteksi otomatis.** Saat game dibuka pertama kali, jalankan tes ringan 5 detik, lalu pilih preset yang mencapai 60 FPS. Nama GPU dibaca lewat ekstensi WEBGL_debug_renderer_info dan ditampilkan di Pengaturan.

### Mode benchmark: VOID BENCH

- Kamera terbang otomatis di jalur tetap selama 90 detik, terbagi 3 segmen:

  1.  Sabuk asteroid padat

  2.  Mendekati black hole dengan lensing penuh

  3.  Event horizon dengan semua efek maksimum

- Input pemain dimatikan dan seed acak dikunci, jadi setiap run identik dan hasilnya adil untuk dibandingkan.

- Metrik yang dicatat: FPS rata-rata, FPS 1% low, FPS minimum, frametime rata-rata (ms), dan grafik frametime per segmen.

- Faktor preset: Low 0,5 · Medium 0,75 · High 1,0 · Ultra 1,5 · Insane 2,2.

- Rumus skor:

```math
\text{Skor} = \operatorname{round}\left( (0{,}7 \cdot \text{FPS}_{\text{rata-rata}} + 0{,}3 \cdot \text{FPS}_{1\%\ \text{low}}) \times 100 \times \text{faktor preset} \right)
```

- Layar hasil: skor besar di tengah, info GPU, browser, resolusi, dan preset, grafik frametime, serta tombol "Simpan sebagai gambar" dan "Ulangi".

- 10 hasil terakhir disimpan di localStorage untuk perbandingan.

## Performa, teknologi, dan struktur proyek

Preset Low harus lancar di laptop biasa. Preset Ultra dan Insane memang sengaja berat untuk stress test.

### Target performa

- Low: minimal 60 FPS di GPU integrated (kelas Intel Iris Xe / AMD Radeon) pada 1080p

- High: minimal 60 FPS di GPU laptop kelas RTX 3050/3060

- Ultra dan Insane: boleh di bawah 30 FPS, karena tujuannya menguji batas

- Loading awal di bawah 8 detik, total ukuran build di bawah 25 MB

- Draw call di bawah 300 per frame (pakai instancing)

- Memori stabil setelah 10 menit bermain (tidak ada memory leak)

- **Pertanyaan terbuka:** GPU laptop Zulian belum dicek. Isi di sini setelah dicek di Task Manager → Performance → GPU.

### Tech stack

| Bagian          | Pilihan                                                           | Alasan                                         |
|-----------------|-------------------------------------------------------------------|------------------------------------------------|
| Build tool      | Vite                                                              | Cepat, ada hot reload                          |
| Bahasa          | TypeScript                                                        | Error ketahuan sebelum dijalankan              |
| Mesin 3D        | Three.js versi terbaru (WebGLRenderer; WebGPU di P2)              | Standar industri 3D web                        |
| Post-processing | postprocessing (pmndrs)                                           | Lebih cepat dari EffectComposer bawaan         |
| Debug           | lil-gui, stats-gl                                                 | Atur parameter dan pantau performa secara live |
| Animasi kamera  | GSAP                                                              | Jalur benchmark dan adegan sinematik           |
| Audio           | Web Audio API                                                     | Tanpa dependensi tambahan                      |
| Model 3D        | Blender 4.x → GLB (Draco), dimuat dengan GLTFLoader + DRACOLoader |                                                |
| Testing         | Playwright (lewat skill webapp-testing)                           | Cek error dan ambil screenshot otomatis        |
| Deploy          | Vercel                                                            | Gratis, tinggal bagikan link                   |

### Struktur folder

```text
void-pilot/
├─ CLAUDE.md
├─ docs/
│ └─ PRD.md
├─ public/
│ ├─ models/ # ship.glb
│ ├─ textures/ # tekstur batu, noise
│ └─ audio/
├─ src/
│ ├─ main.ts
│ ├─ core/ # renderer, game loop, input, state machine
│ ├─ scenes/ # menu, game, benchmark
│ ├─ world/ # blackhole/, skybox/, asteroids/, ship/, particles/
│ ├─ shaders/ # file .glsl
│ ├─ postfx/
│ ├─ gameplay/ # gravitasi, tabrakan, skor, fase misi
│ ├─ benchmark/ # jalur kamera, metrik, skor
│ ├─ ui/ # HUD, menu, pengaturan (HTML/CSS)
│ ├─ audio/
│ └─ config/ # presets.ts, constants.ts
├─ tests/ # Playwright smoke test
├─ index.html
└─ package.json
```

### Sumber aset

Hanya pakai aset berlisensi CC0 atau CC-BY, dan catat semuanya di layar Kredit.

- [Poly Haven](https://polyhaven.com): tekstur dan HDRI CC0

- [ambientCG](https://ambientcg.com): tekstur CC0

- [Freesound](https://freesound.org): efek suara (cek lisensi setiap file)

- [Google Fonts](https://fonts.google.com): Orbitron, JetBrains Mono

- Model pesawat: dibuat sendiri di Blender lewat Blender connector

## Setup Claude Code

Lakukan sekali sebelum Sesi 1. Semua perintah dijalankan di PowerShell atau Windows Terminal, di dalam folder proyek.

### Prasyarat

- [ ] Node.js versi LTS terpasang (cek dengan node -v)

- [ ] Git terpasang (cek dengan git --version)

- [ ] Claude Code terpasang dan sudah login

- [ ] Chrome atau Edge terbaru, dengan hardware acceleration aktif (Settings → System)

- [ ] Blender 4.x terpasang (untuk model pesawat)

- [ ] Akun GitHub dan Vercel (untuk deploy di akhir)

### 1. Siapkan folder proyek

```bash
mkdir void-pilot
cd void-pilot
mkdir docs
git init
```

Export dokumen PRD ini ke Markdown dan simpan sebagai docs/PRD.md. Lalu buat file CLAUDE.md di root folder dengan isi di bagian 4 di bawah.

### 2. Pasang skills

**Wajib: Three.js skills (10 skill: fundamentals, geometry, materials, lighting, textures, animation, loaders, shaders, postprocessing, interaction).** Jalankan di terminal:

```bash
npx -y skills add cloudai-x/threejs-skills --agent claude-code
```

**Wajib: skill resmi Anthropic (webapp-testing untuk tes otomatis dengan Playwright, frontend-design untuk menu dan HUD).** Jalankan di dalam Claude Code:

```text
/plugin marketplace add anthropics/skills
/plugin install example-skills@anthropic-agent-skills
```

Kalau nama perintahnya berbeda, ketik /plugin, lalu cari webapp-testing dan frontend-design dari daftar.

**Opsional: skill grafis khusus game (buatan komunitas).** Buka dan baca dulu SKILL.md-nya di GitHub sebelum dipasang:

```bash
npx -y skills add majidmanzarpour/threejs-game-skills --skill threejs-aaa-graphics-builder --agent claude-code
```

Cek hasilnya: buka Claude Code di folder proyek dan tanya "skill apa saja yang terpasang di proyek ini?"

### 3. Sambungkan Blender

- **Claude Desktop (resmi):** Customize → Connectors → cari Blender → Add. Lalu pasang add-on Blender sesuai petunjuk di halaman Blender MCP Server.

- **Claude Code:** ikuti dokumentasi Blender MCP Server untuk Claude Code. Alternatif buatan komunitas (perlu uv terpasang): claude mcp add blender uvx mcp-for-blender

- Di Blender, tekan N di viewport 3D, buka tab MCP, dan pastikan server berjalan sebelum meminta Claude membuat model.

### 4. Isi CLAUDE.md

```markdown
# VOID PILOT — aturan proyek

- Baca docs/PRD.md sebelum mengerjakan apa pun. PRD adalah sumber kebenaran proyek.
- Stack: Vite + TypeScript + Three.js + postprocessing (pmndrs). Jangan ganti stack tanpa izin.
- Kerjakan satu sesi per waktu sesuai bagian "Tahapan pengerjaan". Jangan lompat sesi.
- Gunakan skill threejs-skills untuk semua kode Three.js, webapp-testing untuk tes, frontend-design untuk UI.
- Semua angka kualitas grafis diambil dari src/config/presets.ts.
- Shader ditulis di src/shaders/*.glsl, bukan string panjang di file TypeScript.
- Jangan membuat objek baru (new Vector3, new Material, dll.) di dalam render loop.
- Setelah setiap perubahan: jalankan npm run build dan tes Playwright, perbaiki semua error console.
- Setelah perubahan visual: ambil screenshot, nilai 1–10 terhadap "Visi visual" di PRD, perbaiki jika di bawah 8.
- Commit git di akhir setiap sesi dengan pesan yang jelas.
- Jelaskan dalam Bahasa Indonesia santai. Zulian masih pemula di terminal, jadi tulis setiap perintah lengkap.
```

## Tahapan pengerjaan

Proyek dibagi menjadi 8 sesi. Satu sesi Claude Code mengerjakan satu tahap saja, lalu di-commit. Urutannya dibuat supaya visual paling "wah" (black hole) muncul paling awal, setelah fondasi siap.

1.  **Sesi 1: Fondasi**

    - Setup Vite + TypeScript, struktur folder, renderer, game loop, resize, stats-gl, lil-gui, state machine (menu, game, benchmark), dan presets.ts

    - Selesai jika: npm run dev jalan, tampil layar dengan penghitung FPS, preset bisa diganti lewat GUI, dan npm run build tanpa error

2.  **Sesi 2: Langit dan black hole**

    - Langit prosedural, shader gravitational lensing, piringan akresi, bloom dan tone mapping

    - Selesai jika: bintang di belakang black hole tampak melengkung, sisi belakang piringan terlihat di atas dan bawah lubang, dan screenshot dinilai minimal 8/10

3.  **Sesi 3: Pesawat dan kontrol**

    - Pesawat placeholder, kontrol Pointer Lock, kamera follow halus, api mesin, environment map

    - Selesai jika: pesawat bisa diterbangkan dengan semua kontrol di tabel Kontrol dan gerakannya terasa halus

4.  **Sesi 4: Asteroid dan gameplay**

    - Sabuk asteroid instanced, tabrakan, hull, energi, sel energi, gravitasi, Fase 1 dan 2, HUD

    - Selesai jika: bisa bermain dari Fase 1 sampai Fase 2, dan bisa kalah saat hull habis

5.  **Sesi 5: Model pesawat Blender**

    - Buat model pesawat lewat Blender connector, export GLB dengan Draco, ganti placeholder

    - Selesai jika: pesawat baru tampil dengan material PBR dan api mesin, tanpa penurunan FPS yang berarti

6.  **Sesi 6: Finale dan audio**

    - Fase 3 sinematik, time dilation, efek dekat horizon, ledakan, audio lengkap, layar hasil

    - Selesai jika: satu sesi bisa dimainkan penuh dari menu sampai layar hasil

7.  **Sesi 7: Benchmark**

    - Jalur kamera VOID BENCH, metrik, rumus skor, riwayat, deteksi preset otomatis, preset Insane

    - Selesai jika: tiga kali run berturut-turut di preset yang sama menghasilkan skor dengan selisih di bawah 5%

8.  **Sesi 8: Polish dan rilis**

    - Menu dan UI dirapikan dengan frontend-design, loading screen, optimasi, tes Playwright lengkap, README, deploy ke Vercel

    - Selesai jika: semua poin di "Definisi selesai" tercentang

## Risiko dan definisi selesai

Risiko terbesar adalah langganan habis sebelum proyek selesai. Karena itu semua P0 dikerjakan lebih dulu, dan setiap sesi ditutup dengan commit.

| Risiko                                            | Dampak                      | Mitigasi                                                                                         |
|---------------------------------------------------|-----------------------------|--------------------------------------------------------------------------------------------------|
| Langganan Claude habis sebelum selesai            | Proyek setengah jadi        | Kerjakan P0 dulu, commit setiap sesi. PRD + CLAUDE.md membuat proyek bisa dilanjutkan kapan saja |
| Shader lensing terlalu berat                      | FPS anjlok                  | Langkah raymarch mengikuti preset, render setengah resolusi lalu upscale                         |
| Konteks Claude Code penuh di sesi panjang         | Hasil melenceng dari visi   | Satu tahap per sesi, ketik /clear di antara sesi, selalu mulai dengan membaca PRD                |
| Model Blender via MCP kurang detail               | Pesawat terlihat murah      | Pakai placeholder yang rapi, perbaiki manual di Blender, atau pakai model CC0                    |
| Hardware acceleration browser mati / tanpa WebGL2 | Layar hitam                 | Cek kemampuan browser saat start, tampilkan pesan yang jelas                                     |
| Lisensi aset bermasalah                           | Tidak aman untuk portofolio | Hanya CC0/CC-BY, semua dicatat di layar Kredit                                                   |

### Definisi selesai (versi 1.0)

- [ ] Semua fitur P0 berjalan tanpa error di console

- [ ] Satu sesi bisa dimainkan penuh dari menu sampai layar hasil

- [ ] Benchmark konsisten: selisih skor di bawah 5% antar run

- [ ] Preset Low minimal 60 FPS di laptop Zulian

- [ ] Ter-deploy di Vercel dan link bisa dibuka di laptop lain

- [ ] README berisi screenshot, GIF gameplay, cara main, dan kredit aset

- [ ] Penilaian visual dari Zulian minimal 9/10

## Lampiran: prompt untuk Claude Code

Salin prompt sesuai sesi ke Claude Code. Pastikan docs/PRD.md dan CLAUDE.md sudah ada di folder proyek sebelum mengirim prompt pertama.

### Prompt Sesi 1 (kirim pertama kali)

```text
Halo! Kita akan membangun game 3D browser bernama VOID PILOT.

Baca docs/PRD.md sampai habis, lalu baca CLAUDE.md. PRD adalah sumber kebenaran proyek ini.

Tentang aku: mahasiswa Rekayasa Perangkat Lunak, paham web, tapi masih pemula di terminal. Aku pakai Windows 11. Jelaskan dengan Bahasa Indonesia santai dan tulis setiap perintah lengkap.

Tugas sekarang: kerjakan HANYA "Sesi 1: Fondasi" di bagian Tahapan pengerjaan.
1. Sebelum menulis kode, ringkas rencanamu dalam poin singkat dan sebutkan skill yang akan kamu pakai.
2. Buat proyek Vite + TypeScript di folder ini (jangan hapus docs/ dan CLAUDE.md), lalu pasang dependensi sesuai tabel Tech stack.
3. Buat struktur folder persis seperti di PRD.
4. Implementasikan semua poin Sesi 1, termasuk presets.ts dengan angka dari tabel preset.
5. Jalankan npm run build, lalu tes dengan skill webapp-testing: buka halaman, pastikan tidak ada error console, ambil screenshot.
6. Commit ke git dengan pesan "sesi 1: fondasi".
7. Laporkan: apa yang sudah jadi, cara aku menjalankannya, dan rencana Sesi 2.

Standar kualitas: ini proyek paling megah yang ingin aku buat. Jangan ambil jalan pintas. Tulis kode rapi dan modular yang siap dikembangkan menjadi visual realistis.
```

### Prompt Sesi 2 sampai 8 (template)

Ganti N dan nama sesi sesuai tahapan. Ketik /clear dulu sebelum memulai sesi baru.

```text
Lanjut proyek VOID PILOT. Baca docs/PRD.md dan CLAUDE.md, lalu cek git log untuk melihat progres terakhir.

Kerjakan "Sesi N: <nama sesi>" sesuai PRD, sampai semua kriteria "Selesai jika" terpenuhi.

Setelah selesai:
1. Jalankan npm run build dan tes Playwright (skill webapp-testing). Perbaiki semua error.
2. Ambil screenshot, nilai hasil visual 1–10 terhadap bagian "Visi visual" di PRD. Kalau di bawah 8, perbaiki dulu.
3. Commit dengan pesan "sesi N: <nama sesi>".
4. Laporkan hasilnya, cara mencobanya, dan rencana sesi berikutnya.
```

### Tambahan untuk Sesi 2 (black hole)

Tempel di bawah template saat mengerjakan Sesi 2:

```text
Ini bagian terpenting proyek. Black hole harus terlihat seperti visualisasi ilmiah sungguhan: lensing raymarching yang benar-benar membelokkan langit di belakangnya, photon ring tipis yang terang, sisi belakang piringan terlihat melengkung di atas dan bawah lubang, Doppler beaming, dan gradasi suhu piringan. Pakai skill threejs-shaders dan threejs-postprocessing. Sediakan parameter di lil-gui (massa, langkah raymarch, kecerahan piringan, kemiringan piringan) supaya aku bisa menyetelnya sendiri.
```

### Tambahan untuk Sesi 5 (Blender)

```text
Pakai Blender connector. Buat model pesawat VOID PILOT di Blender: pesawat tempur luar angkasa ramping, hidung runcing, kokpit kaca, dua mesin besar di belakang, sayap menyapu ke belakang dengan aksen oranye. Maksimal 60 ribu segitiga, material PBR (badan logam abu terang, panel gelap, kaca kokpit, emissive pada mesin dan lampu navigasi). Pusatkan model di origin, hidung menghadap -Z, skala 1 unit = 1 meter. Export sebagai GLB dengan kompresi Draco ke public/models/ship.glb, lalu ganti placeholder di game.
```

### Tambahan untuk Sesi 8 (rilis)

```text
Pakai skill frontend-design untuk merapikan menu utama, HUD, layar hasil, dan loading screen sesuai palet dan tipografi di PRD. Setelah itu bantu aku deploy ke Vercel langkah demi langkah (aku pemula), dan buat README.md lengkap dengan cara main, fitur, tech stack, dan kredit aset.
```

### Prompt saat ada error

```text
Ada masalah: <tempel pesan error atau jelaskan yang terjadi>. Cari penyebabnya dulu dan jelaskan dengan bahasa sederhana sebelum memperbaiki. Setelah diperbaiki, tes ulang dengan Playwright dan pastikan tidak ada error console.
```
