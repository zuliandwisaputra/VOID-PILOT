# Model pesawat (Blender)

Pesawat VOID PILOT dibuat **sepenuhnya dengan skrip** `build_ship.py` (Blender Python API),
jadi bentuknya bisa diulang, diubah angkanya, lalu dibangun ulang kapan saja.

| Hal | Nilai |
| --- | --- |
| Segitiga | ± 39.000 (batas 60.000) |
| Skala | 1 unit = 1 meter, panjang ± 16,4 m, bentang sayap ± 15,5 m |
| Arah | hidung menghadap −Z (glTF), pusat di origin |
| Material PBR | `Hull`, `HullMid`, `HullDark`, `Accent` (oranye), `Glass`, `NozzleMetal` (warna panas lewat warna vertex), `Intake`, `EngineCore`, `NavRed/Green/White`, `Glow` |
| Tekstur | 1 peta ambient occlusion (bake Cycles, 1024²) |
| Empty (anchor efek) | `engineL`, `engineR`, `navL`, `navR`, `navTail`, `beacon`, `cockpit` |
| File game | `public/models/ship.glb` (Draco, ± 400 KB) |

Garis panel logam ditambahkan di game oleh shader (`src/shaders/chunks/hullPanels*.glsl`),
api mesin dan cahaya lampu navigasi menempel ke empty di atas.
Kalau file GLB tidak ada atau gagal dimuat, game otomatis memakai pesawat placeholder.

## Membangun ulang

Butuh [Blender](https://www.blender.org/download/) 4.2 atau lebih baru. Di Windows, pastikan
`blender.exe` bisa dipanggil dari terminal (atau tulis path lengkapnya, contoh
`"C:\Program Files\Blender Foundation\Blender 4.2\blender.exe"`).

1. Bangun model + bake AO (± 30 detik):

   ```bash
   blender --background --python tools/blender/build_ship.py -- --out tools/blender/out/ship_raw.glb
   ```

   Tambahkan `--preview tools/blender/out/preview` untuk render 6 sudut pandang (PNG),
   atau `--no-bake` supaya lebih cepat saat sedang mengutak-atik bentuk.

2. Kompres dengan Draco dan salin ke game:

   ```bash
   npm run ship
   ```

3. Jalankan `npm run dev` dan lihat hasilnya.

## Mengubah desain

Semua ukuran ada di bagian atas tiap fungsi `build_*` dalam `build_ship.py`:
profil badan (`WF`, `FT`, `FB` = lebar, tinggi atas, kedalaman bawah per posisi Z),
`XN` (jarak mesin), `WING_*` (sayap), `CW`/`CH` (kanopi), dan warna di `make_materials()`.
Jika memindahkan kokpit atau nozzle, empty-nya ikut berpindah otomatis.
