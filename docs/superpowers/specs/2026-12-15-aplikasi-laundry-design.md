# Desain Aplikasi Laundry (Google Apps Script + Google Sheets)

## Context
Owner laundry dengan beberapa cabang ingin aplikasi web untuk kasir di HP: input order, kelola pelanggan & harga, pantau cucian yang lama tidak diambil, dan cetak/kirim nota gaya struk minimarket. Database harus Google Sheets, aplikasi di Google Apps Script (gratis, tanpa server). Folder proyek saat ini kosong (hanya `issue.md`).

Sukses = kasir bisa input order dan cetak/kirim nota dari HP dalam < 1 menit; owner bisa memantau semua cabang dari satu dashboard; tidak ada cucian "terlupakan" > 7 hari.

## Goals
- Role **OWNER** (super admin, semua cabang) dan **KASIR** (1 cabang).
- Master data oleh owner: cabang, user, kategori, barang/layanan & harga, setting.
- Kasir: tambah/cari pelanggan, input order, update status, terima pembayaran, cetak/kirim nota.
- Harga per satuan **KG / METER (panjang × lebar) / PCS**, layanan **Standar / Express**, diskon % otomatis untuk **member**.
- Status order: **Diterima → Proses → Selesai → Diambil**, tiap perubahan tercatat (siapa, kapan) dan memunculkan tombol kirim WA.
- Monitoring **terlambat diambil**: > 7 hari (setting) sejak status Selesai.
- Nota: struk thermal (58/80mm), PDF, dan pesan WhatsApp.
- Dashboard dengan filter cabang (owner: semua; kasir: terkunci ke cabangnya) dan rentang tanggal.

## Non-goals (versi 1)
- Kirim WA otomatis via API berbayar (disiapkan adapternya, belum dipakai).
- Stok bahan (deterjen dll), gaji, akuntansi, portal online untuk pelanggan, antar-jemput.
- Bayar DP/cicilan (hanya Lunas di awal atau Bayar saat ambil).

## Anti-goals
- Kasir bisa melihat data cabang lain atau mengubah harga lewat manipulasi request — semua cek role/cabang **wajib di server**, bukan hanya disembunyikan di UI.
- Harga di nota lama berubah ketika owner mengubah harga — item order menyimpan **snapshot** harga & nama.
- Nomor nota dobel ketika dua kasir input bersamaan.

## Keputusan yang sudah diambil user
- Pendekatan: **frontend di GitHub Pages** (`github.com/ajisakty/aplikasi-loundry`) + **Apps Script sebagai JSON API**.
- Perangkat utama: **HP**.
- Pembayaran: Lunas di awal / Bayar saat ambil; metode Tunai / Transfer / QRIS.
- Member: diskon % tetap (diatur owner).
- Batas terlambat: 7 hari setelah Selesai.
- WA: karena otomatis butuh API berbayar → pakai link `wa.me/62…` dengan pesan terisi.

## Approaches yang dipertimbangkan
1. SPA di Apps Script — satu deploy, tidak reload antar menu. Kekurangan: banner Google & URL panjang. (Awalnya dipilih, diganti pada 2026-12-15.)
2. Multi-halaman Apps Script — paling sederhana tapi reload 2–4 dtk tiap menu; lambat untuk kasir.
3. **Frontend di GitHub Pages + Apps Script sebagai API (dipilih)** — UI bersih tanpa banner, URL pendek, bisa dipasang di home screen (PWA manifest). Konsekuensi: dua deploy (Pages otomatis via GitHub Actions, API via clasp), CORS diatasi dengan request `POST` ber-`Content-Type: text/plain`, repo harus public (data tetap di Sheets, bukan di repo).

## Arsitektur
- **Frontend (`web/`, GitHub Pages)**: `index.html` statis + `js/` + `css/`, Alpine.js + Tailwind CSS dari CDN (versi dikunci). Mobile-first, navigasi bawah (Order, Pelanggan, Monitoring, Dashboard, Master*). *Master hanya owner. URL API di `web/js/config.js`. Token sesi disimpan di `localStorage`. Deploy otomatis lewat `.github/workflows/pages.yml` saat push ke `main`.
- **API (`api/`, Apps Script via clasp)**: satu web app (`executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`). `doPost(e)` membaca JSON `{action, token, payload}`, memanggil handler dari tabel `ACTIONS`, mengembalikan JSON `{ok:true, data}` atau `{ok:false, error}`. Tidak ada `google.script.run`. Struk HTML dibuat di server (satu sumber untuk cetak dan PDF) lalu ditampilkan frontend di iframe untuk dicetak.
- **Backend (`api/*.js`)**:
  - `Db.gs` — repositori generik per sheet (baca header → objek, insert, update by id), `LockService` untuk tulis & nomor nota, `CacheService` untuk master data.
  - `Auth.gs` — login username/password (hash SHA-256 + salt), token sesi di CacheService (TTL 8 jam), `requireUser(token, roles)` dipanggil di **setiap** fungsi publik; kasir dipaksa ke `branch_id` miliknya.
  - `Master.gs` — CRUD cabang, user, kategori, barang, setting (OWNER).
  - `Customers.gs` — cari by nama/no WA, tambah, edit, flag member.
  - `Orders.gs` — buat order (hitung ulang harga di server, bukan percaya client), update status + log, bayar, nomor nota.
  - `Dashboard.gs` — agregasi omzet, jumlah per status, terlambat diambil, belum lunas.
  - `Invoice.gs` — render HTML struk; buat PDF (`getAs('application/pdf')`) ke folder Drive per bulan, link "siapa pun dengan link dapat melihat".
  - `Notify.gs` — builder pesan WA + link `wa.me`; antarmuka `sendNotification(order, event)` agar nanti bisa diganti API berbayar (Fonnte/WA Cloud API).
- **Setup**: fungsi `setup()` sekali jalan membuat semua sheet + header + user owner awal.
- **Pengembangan**: kode API di-push dengan **clasp** (rootDir `api/`); frontend di-push ke GitHub. Logika murni (harga, nota, status, pesan WA, agregasi) dites di Node (`node --test`).

## Skema Spreadsheet (satu sheet per tabel, baris 1 = header)
| Sheet | Kolom |
|---|---|
| Settings | key, value (nama_usaha, alamat_pusat, batas_hari_terlambat=7, diskon_member_persen, footer_nota, drive_folder_id) |
| Branches | branch_id, nama, alamat, telp, kode_nota, lebar_struk (58/80), aktif |
| Users | user_id, username, password_hash, salt, nama, role (OWNER/KASIR), branch_id, aktif |
| Categories | category_id, nama, aktif |
| Items | item_id, category_id, nama, satuan (KG/METER/PCS), harga_standar, harga_express, est_hari_standar, est_hari_express, aktif |
| Customers | customer_id, nama, no_wa (format 62…), alamat, is_member, created_branch_id, created_at |
| Orders | order_id, no_nota, branch_id, customer_id, kasir_id, layanan (STANDAR/EXPRESS), tgl_masuk, estimasi_selesai, subtotal, diskon_persen, diskon_rp, total, status, tgl_selesai, tgl_diambil, status_bayar (LUNAS/BELUM), metode_bayar, tgl_bayar, catatan, pdf_url |
| OrderItems | order_item_id, order_id, item_id, nama_item, satuan, qty, panjang, lebar, harga_satuan, subtotal |
| StatusLog | log_id, order_id, status, user_id, waktu |

## Aturan bisnis
- Harga baris: KG → `berat × harga`; PCS → `jumlah × harga`; METER → `panjang × lebar × harga` (per m²). Harga = `harga_express` jika layanan Express.
- Layanan Standar/Express dipilih **per order**; estimasi selesai = tgl_masuk + max(est_hari item).
- Diskon member = `diskon_member_persen` dari Settings × subtotal; total dibulatkan ke rupiah.
- Nomor nota: `{kode_nota}-{YYYYMMDD}-{urut 3 digit}`, urut per cabang per hari, dibuat di dalam lock.
- Status hanya maju berurutan; "Diambil" ditolak jika status_bayar = BELUM (harus bayar dulu di layar yang sama).
- Terlambat = status Selesai dan `hari_ini − tgl_selesai > batas_hari_terlambat`.
- Kasir: semua query difilter `branch_id` = cabangnya; tidak bisa akses Master.

## Layar (HP)
1. Login.
2. **Order Baru**: cari/tambah pelanggan → pilih kategori & barang → isi berat/jumlah/panjang×lebar → Standar/Express → ringkasan (diskon member otomatis) → Lunas sekarang / Bayar saat ambil → Simpan → layar nota (Cetak, PDF, Kirim WA).
3. **Daftar Order**: tab per status, cari no nota/nama/WA, tombol ubah status → setelah update muncul "Kirim WA".
4. **Monitoring**: daftar terlambat diambil (urut hari terlama) + tombol pengingat WA.
5. **Pelanggan**: daftar, cari, tambah/edit, member.
6. **Dashboard**: kartu omzet hari ini/bulan ini, jumlah per status, belum lunas, grafik omzet harian; filter cabang (owner) & tanggal.
7. **Master (owner)**: Cabang, User, Kategori, Barang & Harga, Setting.

## Nota / Invoice
- Struk gaya minimarket: nama usaha & cabang, no nota, tanggal, kasir, pelanggan, daftar item (qty/ukuran × harga), subtotal, diskon, total, status bayar & metode, estimasi selesai, footer.
- **Cetak thermal dari HP Android**: struk HTML selebar 58/80mm → dicetak lewat aplikasi **RawBT** (print service Android ke printer Bluetooth). Dari PC: dialog print biasa.
- **PDF**: disimpan di Drive, link dikirim di pesan WA.
- **WA**: `https://wa.me/62xxxx?text=...` berisi ringkasan nota/status + link PDF.

## Keputusan yang saya ambil (bisa dikoreksi)
- Harga & barang berlaku sama untuk semua cabang.
- Pelanggan dibagi antar cabang (dicari by no WA).
- Login sendiri (username/password di Sheet), bukan akun Google.
- Layanan Standar/Express per order, bukan per item.
- Lebar struk diatur per cabang.
- Link PDF bersifat publik-dengan-link (perlu agar pelanggan bisa membuka dari WA).

## Risiko / batasan
- Apps Script: ~1–3 dtk per panggilan server; dibatasi dengan cache master data dan sedikit round-trip.
- Sheets mulai lambat > ~50 ribu baris order; rencana arsip per tahun ke spreadsheet lain.
- Kuota harian Apps Script (akun gratis) cukup untuk skala laundry kecil–menengah.

## Urutan pengerjaan (ringkas, detail di writing-plans)
1. Setup proyek clasp + `setup()` sheet + Db/Auth.
2. Master data (owner).
3. Pelanggan.
4. Order baru + perhitungan harga + nomor nota.
5. Nota: HTML struk, cetak, PDF, WA.
6. Daftar order & update status + log.
7. Monitoring terlambat.
8. Dashboard + filter cabang.

## Verifikasi
- Unit test sederhana di Apps Script (`Tests.gs`) untuk perhitungan harga (KG/METER/PCS, express, diskon member), nomor nota, aturan status, dan pembatasan cabang kasir.
- Deploy versi test; uji manual di HP: login owner & kasir dua cabang, kasir tidak bisa melihat cabang lain / Master, input order tiap satuan, cetak via RawBT, buka PDF dari WA, ubah tgl_selesai mundur 8 hari → muncul di Monitoring, dashboard filter cabang sesuai.
- Langkah setelah persetujuan: simpan desain ini ke `docs/superpowers/specs/2026-12-15-aplikasi-laundry-design.md`, lalu buat rencana implementasi detail (skill writing-plans).
