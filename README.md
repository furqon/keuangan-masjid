# Keuangan Masjid

Aplikasi web sederhana untuk mencatat dan melaporkan keuangan masjid: mutasi
rekening BSI, penerimaan QRIS BRImo, dan kas tunai dalam satu pembukuan.

![Laporan keuangan dan rekap kategori](docs/screenshot-laporan.png)

*Rekap per kategori di atas rekap bulanan, dengan filter bulan dan unduhan Excel.*

## Fitur

- **Laporan** tahunan: ringkasan pemasukan, pengeluaran, dan saldo; rekap
  kategori bertingkat dengan filter bulan di atas rekap bulanan; rincian
  kategori per bulan; transaksi tanpa kategori; unduhan Excel per tahun
  maupun per bulan.
- **Transaksi**: pencarian global, panel filter (periode, sumber, kategori,
  nominal, catatan) dengan tombol Terapkan, chip filter aktif yang bisa dihapus
  satu per satu, kategori bertingkat maupun "tanpa kategori", penandaan
  kategori serta catatan bebas langsung dari tabel tanpa memuat ulang halaman
  sehingga baris dan posisi gulir tetap; ekspor Excel/CSV.
- **Upload** tiga sumber dengan tab terpisah: mutasi BSI (.xls/.xlsx), laporan
  QRIS BRImo (.xlsx), dan kas tunai (Excel per bulan). Duplikat otomatis dilewati
  sehingga upload ulang aman, template tersedia, dan riwayat unggahan bisa
  dibatalkan oleh admin.
- **Kategori** bertingkat dengan pemisah `-` (mis. `Pengeluaran-Operasional-Listrik`)
  yang otomatis ditampilkan sebagai pohon.
- **Pengguna & peran**: admin (semua), editor (upload, kategori, penandaan),
  user (hanya melihat). Ganti password sendiri di halaman **Akun Saya**.
- **Password awal wajib diganti**: akun yang dibuat admin (termasuk admin
  pertama) dan akun yang passwordnya direset harus mengganti password setelah
  masuk; seluruh halaman lain terkunci sampai password baru disimpan.
- **Pengaturan**: nama masjid, statistik data, dan pemantauan keamanan dasar
  (helmet CSP, CSRF token, rate limit login, hash bcrypt).

## Menjalankan

```powershell
npm install
Copy-Item .env.example .env      # isi SESSION_SECRET & ADMIN_PASSWORD
npm run seed                     # opsional: data demo dari file di docs/
npm start                        # http://localhost:3457
```

Buka `http://localhost:3457`, masuk dengan akun `ADMIN_USERNAME` / `ADMIN_PASSWORD`
dari `.env`. Akun admin hanya dibuat saat tabel pengguna masih kosong.

### Menjalankan dengan PM2

```powershell
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup # jalankan perintah yang ditampilkan
pm2 logs keuangan-masjid
```

Setelah memperbarui kode, jalankan `pm2 reload keuangan-masjid`. Mode
`production` memakai cookie sesi khusus HTTPS, jadi gunakan hanya bila aplikasi
sudah dilayani lewat HTTPS:

```powershell
pm2 start ecosystem.config.js --env production
```


Perintah lain:

| Perintah | Keterangan |
| --- | --- |
| `npm run dev` | Jalankan dengan `--watch` (restart otomatis) |
| `npm run seed` | Impor file contoh di `docs/` + kategori contoh |
| `npm run seed -- --reset` | Hapus transaksi & riwayat upload lalu impor ulang |
| `npm run recalculate` | Hitung ulang total per sumber dari transaksi yang tersimpan |
| `npm test` | Uji otomatis (`node:test`) |

## Konfigurasi (`.env`)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3457` | Port HTTP |
| `HOST` | `0.0.0.0` | Alamat bind |
| `SESSION_SECRET` | — | Wajib; gunakan string acak panjang |
| `SESSION_MAX_AGE_HOURS` | `12` | Umur sesi login |
| `TRUST_PROXY` | `false` | `true` bila di belakang reverse proxy |
| `DATABASE_PATH` | `./data/keuangan.db` | Lokasi database SQLite |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / — | Akun admin awal |
| `UPLOAD_MAX_MB` | `10` | Batas ukuran file upload |

## Format data yang diimpor

- **BSI**: file mutasi rekening (.xls berupa tabel HTML atau .xlsx). Kolom Debet
  menjadi pengeluaran, Kredit menjadi pemasukan. Duplikat dikenali dari nomor
  referensi + tanggal + jam + nominal.
- **QRIS BRImo**: laporan transaksi merchant .xlsx; hanya baris dengan status
  `Sales Success` yang masuk, nomor referensi jadi kunci unik.
- **Kas tunai**: Excel dengan kolom bulan (`YYYY-MM`), keterangan, pemasukan,
  pengeluaran. Fingerprint baris dipakai sebagai kunci deduplikasi.

Template Excel untuk tiap sumber bisa diunduh dari halaman **Upload**.

## Struktur

```
ecosystem.config.js konfigurasi proses PM2
src/config.js        memuat & memvalidasi .env
src/db.js            skema SQLite, seed admin & pengaturan
src/app.js           express, helmet/CSP, session, router
src/routes/          halaman: auth, laporan, transaksi, upload, kategori, pengguna, pengaturan
src/services/        importer, laporan, transaksi, ekspor & template
src/middleware/      auth, csrf, flash, rate limit login
views/               template EJS (layout + partial)
public/              app.css, app.js, favicon
test/                uji node:test
```

Panduan kontribusi & aturan commit ada di [AGENTS.md](AGENTS.md).

## Lisensi

MIT.
