# Arah ke depan: domain sendiri + migrasi dari Apps Script/Sheets

## Context
Aplikasi laundry v1 sudah live:
- Tampilan di GitHub Pages: `web/`, Alpine.js + Tailwind.
- API di Google Apps Script: `api/`.
- Database: Google Sheets.

Hasil ukur menunjukkan API lambat:
- ±1,5 detik per panggilan paling ringan (start script + redirect Google).
- 3,5–6 detik saat membaca Sheets.
- PDF ± beberapa detik.

Keputusan user:
- **Sendiri dulu, jual nanti.** Dipakai laundry sendiri, tapi fondasinya siap dijadikan produk (SaaS).
- **Data tidak wajib di Google Sheets.**
- **Budget: gratis dulu**, hanya bayar domain.

Hasil yang dituju:
- Domain sendiri.
- Aksi terasa instan, sekitar 0,1–0,4 detik.
- Biaya Rp0/bulan selama masih kecil.
- Struktur data sudah multi-laundry, supaya nanti bisa dijual tanpa menulis ulang.

## Arsitektur yang direkomendasikan

| Bagian | Sekarang | Nanti |
|---|---|---|
| Tampilan | GitHub Pages | **Cloudflare Pages** (gratis, domain sendiri, CDN cepat di Indonesia). GitHub Pages juga bisa pakai domain, tapi Cloudflare lebih fleksibel untuk subdomain per laundry nanti. |
| Domain | — | Beli di registrar lokal/Cloudflare. `.my.id` ±Rp15 rb/th untuk awal; `.com` ±Rp150–200 rb/th untuk merek. DNS di Cloudflare. |
| API | Apps Script `doPost` | **Supabase Edge Function `api`** (TypeScript/Deno) dengan **kontrak yang sama** `{action, token, payload}` → `{ok, data / error}`, jadi `web/js/api.js` hampir tidak berubah. |
| Database | Google Sheets | **Supabase Postgres** (region Singapura). Gratis 500 MB, cukup untuk ratusan ribu order. |
| Login | Username/password di sheet Users | **Supabase Auth**. Owner membuat akun kasir lewat Edge Function (admin API). Role & cabang ada di tabel `members`. |
| Keamanan data | Cek role di Apps Script | Cek role di Edge Function **plus Row Level Security** Postgres per `laundry_id`, sebagai lapis kedua. |
| Nota/PDF | PDF di Google Drive (lambat) | **Halaman nota publik** `https://domainmu/n/<kode-acak>`, dibuat instan dari data order. Link ini yang dikirim di WA. Pelanggan yang butuh file PDF bisa Print → Save as PDF. |
| Laporan ke Sheets/Excel | Langsung di Sheets | Tombol **Ekspor CSV/Excel** di dashboard. |

**Kenapa Supabase, bukan VPS:**
- Gratis.
- Tidak perlu merawat server, backup harian, login siap pakai.
- Postgres menjamin nomor nota unik dan transaksi aman. Masalah concurrency di Sheets hilang.

**Batasan paket gratis:**
- Project di-pause jika 7 hari tidak dipakai. Laundry yang buka tiap hari tidak akan kena.
- Edge Function 500 rb panggilan/bulan.
- Kalau dua batas ini terlewati, upgrade ±US$25/bln.

## Yang dipakai ulang dari kode sekarang
- **Logika murni**, porting langsung ke Edge Function karena sudah JS tanpa API Google:
  - `api/Pricing.js` (calcLine, calcOrder, estimateDone)
  - `api/Rules.js` (nextNota, canTransition, isOverdue)
  - `api/Notify.js` (pesan WA)
  - `api/Receipt.js` (renderReceipt)
  - `api/Aggregate.js` (summarize)
  - `api/Util.js`
  - Tesnya di `tests/*.test.js` ikut dipakai.
- **Frontend** `web/` hampir utuh. Yang berubah:
  - `web/js/config.js` (URL API)
  - `web/js/api.js` (header Authorization)
  - Login memakai Supabase Auth.
  - Tombol PDF diganti link nota.
- **Yang ditulis ulang:**
  - `api/Db.js` (diganti query Postgres)
  - `api/Auth.js` (Supabase Auth)
  - `api/Invoice.js` (halaman nota)
  - `Setup.js` (diganti migration SQL)

## Skema multi-laundry (siap SaaS)
- Semua tabel dapat kolom `laundry_id`: `laundries`, `branches`, `members` (user↔laundry↔role↔cabang), `categories`, `items`, `customers`, `orders`, `order_items`, `status_log`, `settings`.
- Untuk sekarang hanya ada 1 baris `laundries`.
- Nota unik dijamin constraint `unique(laundry_id, no_nota)`, dan dibuat di dalam transaksi.

## Tahapan
1. **Domain sekarang (opsional, 15 menit, tanpa migrasi).**
   - Beli domain.
   - Arahkan ke GitHub Pages: tambah file `web/CNAME` + DNS CNAME `ajisakty.github.io`.
   - Aktifkan HTTPS di Settings → Pages.
2. **Migrasi ke Supabase + Cloudflare Pages.** Proyek tersendiri: brainstorm → desain → rencana → kerjakan.
   - Buat project Supabase, migration SQL + RLS.
   - Edge Function `api` dengan action yang sama.
   - Pindahkan data dari Sheets (skrip ekspor sekali jalan).
   - Ganti `config.js`, deploy ke Cloudflare Pages dengan domain.
   - Apps Script dibiarkan hidup beberapa minggu sebagai cadangan, lalu dimatikan.
3. **Nanti, saat siap dijual (SaaS).**
   - Pendaftaran laundry baru.
   - Subdomain per laundry (mis. `namalaundry.domainmu.com`).
   - Paket langganan + pembayaran (Midtrans/Xendit).
   - Halaman admin pemilik platform.
   - Kebijakan privasi & syarat layanan.
   - Mungkin WA otomatis (API berbayar, dibebankan ke pelanggan SaaS).

## Verifikasi (untuk tahap 2, saat dikerjakan)
- Tes logika murni yang ada tetap hijau.
- Tes baru untuk Edge Function memakai Supabase lokal (`supabase start`).
- Ukur waktu respons dari Indonesia, target < 0,5 detik per aksi.
- Uji dua kasir menyimpan bersamaan → nota unik.
- Uji RLS: kasir cabang A tidak bisa membaca cabang B, laundry X tidak bisa membaca laundry Y.
