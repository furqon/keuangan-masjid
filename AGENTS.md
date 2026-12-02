# AGENTS.md

Panduan kerja untuk agen otomatis (dan kontributor manusia) pada repositori ini.

## Ringkasan proyek

Aplikasi web pembukuan keuangan masjid. Server-rendered Node.js + Express 5 + EJS,
SQLite (better-sqlite3). Tanpa build tool dan tanpa framework frontend.

```
src/            server, routing, service, utilitas
src/routes/     endpoint per halaman (auth, reports, transactions, uploads, users, settings, categories)
src/services/   importer (BSI/QRIS/kas), laporan, transaksi, file ekspor & template
src/middleware/ auth, CSRF, flash, rate limit login
views/          halaman EJS (layout base + partial)
public/         CSS & JS statis (tanpa inline script/style, lihat CSP)
test/           uji otomatis node:test
docs/           spesifikasi (reqs.md); file contoh mutasi BSI, QRIS, kas (lokal, tidak di-commit)
data/           database SQLite lokal (tidak di-commit)
```

## Aturan wajib

1. **Bahasa.** Semua teks antarmuka dalam Bahasa Indonesia. Semua nama variabel,
   komentar, dan pesan commit dalam Bahasa Inggris.
2. **Git over SSH.** Remote harus `git@github.com:furqon/keuangan-masjid.git`
   (gaya `ssh://git@github.com/...`). Jangan pernah memakai URL HTTPS.
3. **Commit setiap perubahan kode.** Satu commit per perubahan logis, dengan
   pesan gaya Conventional Commits: `feat: ...`, `fix: ...`, `chore: ...`,
   `docs: ...`, `test: ...`, `style: ...`, `refactor: ...`.
   Jangan menggabungkan beberapa fitur berbeda dalam satu commit.
4. **Push hanya setelah terverifikasi.** Sebelum `git push`:
   - `npm test` lulus,
   - aplikasi bisa dijalankan (`npm start`) dan halaman utama terbuka tanpa error,
   - tidak ada perubahan tak sengaja (`git status`) dan tidak ada rahasia di diff.
5. **Jangan commit rahasia.** `.env` hanya lokal; gunakan `.env.example`.
   Jangan commit `data/` (database), file sampah, atau file contoh dari `docs/`.

## Alur kerja

```powershell
npm install
Copy-Item .env.example .env   # lalu isi SESSION_SECRET dan ADMIN_PASSWORD
npm run seed                  # opsional: isi data demo dari docs/
npm start                     # http://localhost:3457
npm test
```

Setiap perubahan kode: jalankan `npm test`, restart server (ubah kode tidak
hot-reload), cek halaman terkait, lalu commit & push.

## Konvensi teknis

- **Uang** disimpan sebagai bilangan bulat rupiah (bisa negatif). Format tampilan
  lewat `src/utils/money.js` (`formatRupiah` memakai tanda minus Unicode).
- **Tanggal** tersimpan `YYYY-MM-DD`; gunakan `src/utils/dates.js` (tanpa drift zona waktu).
- **Deduplikasi** transaksi: `UNIQUE (source, dedupe_key)`, insert memakai
  `INSERT OR IGNORE`. Kunci BSI = referensi|tanggal|jam|nominal, QRIS = nomor
  referensi, kas = fingerprint baris.
- **Otorisasi**: admin (semua), editor (upload, kategori, penandaan transaksi),
  user (hanya melihat laporan & transaksi). Pakai `requireAdmin`/`requireEditor`.
- **CSRF**: semua POST memakai `_csrf`; upload multipart diverifikasi di route
  setelah multer selesai membaca body.
- **CSP**: `script-src 'self'`, `style-src 'self'`. Tidak boleh ada
  `<script>` inline, atribut `style="..."`, atau manipulasi `element.style`.
  Gunakan class CSS, atau text prefix untuk indentation dinamis.
- **Query** selalu parameterized (`db.prepare(...).run/get/all`).
- **Kategori bertingkat** memakai pemisah `-`; induk yang tidak tersimpan di
  tabel dibuat otomatis sebagai baris grup di halaman kategori, dan nominal
  di laporan dijumlahkan ke seluruh induknya.
- **CSS**: edit `public/css/app.css` secara bertahap (`edit`), jangan menimpa
  seluruh file dalam satu tulisan.

## Kriteria selesai

- `npm test` hijau, tidak ada error di konsol server,
- halaman responsif (desktop & ±375px) tanpa overflow horizontal,
- `npm audit` tanpa kerentanan yang diketahui,
- perubahan di-commit dengan pesan jelas dan di-push ke `main` setelah terverifikasi.
