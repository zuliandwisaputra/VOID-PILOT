# Deploy VOID PILOT ke Vercel (langkah demi langkah)

Panduan ini untuk pemula. Hasil akhirnya: link seperti `https://void-pilot.vercel.app` yang bisa dibuka di
laptop mana pun. Gratis, tanpa kartu kredit.

Pengaturan build sudah disiapkan di `vercel.json` (build `npm run build`, hasil di folder `dist`), jadi kamu
tidak perlu mengubah apa pun di Vercel.

## 1. Gabungkan hasil kerja ke branch `main`

Semua hasil kerja (Sesi 1–8) ada di repositori GitHub `zuliandwisaputra/void-pilot`, di branch
`claude/practical-dijkstra-ndgflp`. Branch `main` baru berisi commit awal. Vercel menjadikan `main` sebagai versi
produksi, jadi gabungkan dulu lewat situs GitHub (tidak perlu terminal):

1. Buka <https://github.com/zuliandwisaputra/void-pilot/compare/main...claude/practical-dijkstra-ndgflp>.
2. Pastikan tulisannya **base: main** ← **compare: claude/practical-dijkstra-ndgflp**, lalu klik
   **Create pull request**. Klik **Create pull request** sekali lagi.
3. Tunggu sebentar, lalu klik **Merge pull request** → **Confirm merge**.

Sekarang `main` berisi game lengkap.

> **Kalau nanti kamu mengubah kode di laptop sendiri**, kirim perubahannya ke GitHub. Buka **PowerShell** di
> folder proyek, lalu jalankan satu per satu:
>
> ```bash
> git add -A
> ```
>
> ```bash
> git commit -m "perubahan terakhir"
> ```
>
> ```bash
> git push
> ```
>
> Cek nama branch-mu dengan `git branch`. Vercel men-deploy `main` sebagai versi produksi, dan branch lain
> sebagai *preview*.

## 2. Buat akun Vercel

1. Buka <https://vercel.com/signup>.
2. Pilih **Hobby** (gratis), isi nama kamu.
3. Klik **Continue with GitHub**, lalu izinkan Vercel membaca akun GitHub-mu.

## 3. Impor proyek

1. Buka <https://vercel.com/new>.
2. Di bagian **Import Git Repository**, cari `void-pilot`, lalu klik **Import**.
   - Kalau repositorinya tidak muncul, klik **Adjust GitHub App Permissions** dan beri akses ke
     repositori `void-pilot`.
3. Di halaman **Configure Project**:
   - **Project Name**: `void-pilot` (ini menjadi bagian link-mu).
   - **Framework Preset**: Vite (biasanya terisi otomatis).
   - **Root Directory**: biarkan `./`.
   - **Build and Output Settings** dan **Environment Variables**: tidak perlu diubah.
4. Klik **Deploy**.

Tunggu sekitar 1–2 menit. Kalau berhasil, muncul layar **Congratulations!** dengan pratinjau game.

## 4. Buka dan bagikan link

1. Klik **Continue to Dashboard**.
2. Di bagian **Domains** ada link seperti `void-pilot.vercel.app` (atau `void-pilot-xxxx.vercel.app` kalau
   nama itu sudah dipakai orang). Itulah link game-mu.
3. Tempel link itu di bagian atas `README.md` (baris "Main sekarang").
4. Coba buka link-nya di laptop lain atau minta teman membukanya, sesuai kriteria "Definisi selesai" di PRD.

## 5. Update berikutnya otomatis

Setiap kali kamu menjalankan `git push` ke branch `main`, Vercel otomatis membangun dan men-deploy ulang.
Push ke branch lain menghasilkan link *preview* terpisah, jadi versi utama tidak terganggu.

## Kalau ada masalah

| Gejala | Penyebab & solusi |
| ------ | ----------------- |
| Build gagal di Vercel dengan pesan `error TS…` | Ada error TypeScript. Jalankan `npm run build` di laptop, perbaiki errornya, lalu push lagi. |
| Build gagal dengan pesan versi Node | Di Vercel buka **Settings → Build and Deployment → Node.js Version**, pilih versi terbaru (22.x atau lebih baru), lalu klik **Redeploy**. |
| Halaman terbuka tapi layar hitam atau muncul pesan WebGL | *Hardware acceleration* browser mati. Di Chrome/Edge: **Settings → System → Use graphics acceleration when available**, nyalakan, lalu buka ulang browser. |
| Game terasa patah-patah | Buka **Pengaturan** di menu lalu turunkan preset, atau klik **Deteksi otomatis**. |
| Perubahan terbaru tidak muncul | Tekan `Ctrl + Shift + R` untuk memuat ulang tanpa cache, atau cek tab **Deployments** di Vercel apakah build terakhir berhasil. |

## Alternatif: deploy lewat terminal

Kalau lebih suka terminal, pasang Vercel CLI sekali saja:

```bash
npm install -g vercel
```

Lalu dari folder proyek:

```bash
vercel
```

Ikuti pertanyaannya (login, pilih akun, terima pengaturan bawaan). Perintah itu membuat link *preview*. Untuk
versi produksi:

```bash
vercel --prod
```
