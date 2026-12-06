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

## Catatan teknis (konvensi kode)

- Perintah: `npm run dev` (server lokal), `npm run build` (cek tipe + build), `npm test` (Playwright).
- Shader GLSL di `src/shaders/` memakai `#import nama-file;` untuk menyisipkan potongan shader lain
  (vite-plugin-glsl). `#include <...>` tetap milik Three.js, jangan dipakai untuk file sendiri.
- Skala dunia: 1 unit = 1 meter. Black hole KALA ada di origin; radius Schwarzschild (Rs) ada di
  `src/config/constants.ts`. Shader black hole bekerja dalam satuan Rs.
- Tambah `?debug` di URL (atau tekan tombol backtick `` ` ``) untuk membuka lil-gui + stats-gl.
- API debug untuk tes otomatis tersedia di `window.__VOID__` (lihat `src/core/DebugApi.ts`).
- Pesawat: hidung menghadap −Z, 1 unit = 1 m. Efek menempel ke anchor bernama `engineL`, `engineR`,
  `navL`, `navR`, `navTail`, `beacon`, `cockpit` (lihat `src/world/ship/ShipModel.ts`). Model GLB
  dari Blender wajib punya empty dengan nama yang sama.
- Model pesawat: dibuat skrip `tools/blender/build_ship.py` → `npm run ship` (Draco) →
  `public/models/ship.glb`, dimuat `ShipGltf.ts` saat loading (placeholder = cadangan). Material
  dikenali dari namanya (`Hull`, `EngineCore`, …); penyesuaian di `TWEAKS`. Lihat `tools/blender/README.md`.
- Kamera: `CameraRig` (chase / cockpit / cinematic). Tes kontrol memakai `__VOID__.ship()` dan
  `__VOID__.mouse(dx, dy)` (gerakan mouse sintetis tanpa Pointer Lock).
- Asteroid: `src/world/asteroids/` — 5 varian × 2 LOD (InstancedMesh), tekstur batu dibuat di GPU
  (`rockBake.frag`). Kepadatan sabuk di `ASTEROIDS` (constants.ts), sama di semua preset; preset hanya
  mengatur jarak pandang. Peta sabuk/debris di `belt.ts`. Tabrakan: `AsteroidField.collide()`.
- Gameplay: `src/gameplay/` (Mission = tahap & fase, gravity, collisions, score). Tes memakai
  `__VOID__.mission()`, `teleport(rs)`, `ram()`, `seekCell()`, `setHull(v)`, `god(true)`.
- Finale: `HorizonSequence` (CameraScript, 3 shot + whiteout, angka di `HORIZON` constants.ts) dipicu
  `Mission` saat < `HORIZON.cinematicRs`; lalu `ResultsScreen`. Kehancuran pesawat: `ShipWreck`.
  Tes: `__VOID__.horizon()`, `screenFx()`, `best()`.
- Audio: `src/audio/` — seluruhnya prosedural (Web Audio, tanpa file). AudioContext baru dibuat setelah
  klik/tombol pertama. Nada mengikuti dilatasi waktu. Tes: `__VOID__.audio()` (state, meter dBFS).
- Benchmark: `src/benchmark/` — `BenchPath` (CameraScript, jalur tetap 90 dtk = 3 segmen × 30 dtk, murni fungsi
  waktu `t`), `BenchMetrics` (skor & riwayat), `FrametimeGraph`, `shareImage` (PNG 1600×900), `AutoDetect`.
  Scene: `BenchmarkScene` (intro → warmup → run → results, juga mode `detect`). Run selalu deterministik:
  drift asteroid dari tabel, koridor dibersihkan (`clearCorridor`), efek di-`reseed`. Tes:
  `__VOID__.bench()`, `benchStart(speed)`, `benchPose(t)`, `autoDetect()`; `?nodetect` melewati kalibrasi.
- Rilis (Sesi 8): photo mode = `PhotoCamera` (CameraScript orbit, `src/gameplay/`) + `PhotoScreen` (UI), dipicu
  tombol F atau menu Jeda; screenshot dirender ulang sampai 4K lewat `Renderer.setExtraScale` (angka di `PHOTO`,
  presets.ts). Tes: `__VOID__.photo()`, `photoDrag(dx, dy, wheel)`. Spinner `#boot` di index.html dilepas
  `dismissBoot()` (main.ts). Deploy: `vercel.json` + panduan `docs/DEPLOY.md`; media README di `docs/media/`.
- Skrip Playwright yang menjalankan banyak frame dengan `loop.step()`: beri jeda ke event loop (satu `evaluate`
  per beberapa frame). Di SwiftShader, puluhan frame dalam satu panggilan sinkron menumpuk memori sampai crash.
