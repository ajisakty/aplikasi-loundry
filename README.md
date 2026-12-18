# Aplikasi Laundry

Aplikasi kasir laundry multi-cabang. Tampilan (folder `web/`) di-hosting di **GitHub Pages**, server/API (folder `api/`) berjalan di **Google Apps Script**, dan data disimpan di **Google Sheets**.

- **Owner**: akses penuh — cabang, user, kategori, barang & harga, setting, dashboard semua cabang.
- **Kasir**: pelanggan, order baru, update status, pembayaran, cetak/kirim nota — hanya cabangnya sendiri.

## Coba di komputer (tanpa Google)

```bash
npm run dev
```
Buka http://localhost:8080, login `owner` / `owner123`. Data tersimpan di memori dan hilang saat server dimatikan.

## Tes

```bash
npm test
```

## Pemasangan pertama

### 1. API (Google Apps Script)
1. Aktifkan Apps Script API: https://script.google.com/home/usersettings
2. Login clasp (membuka browser): `clasp login`
3. Buat spreadsheet + script terikat:
   ```bash
   clasp create-script --type sheets --title "Aplikasi Laundry" --rootDir api
   clasp push
   ```
   Perintah ini membuat `.clasp.json` dan spreadsheet baru di Google Drive.
4. Buka script (`clasp open-script`), pilih fungsi **`setup`**, klik **Run**, lalu izinkan akses. Sheet-sheet database dibuat otomatis dan user `owner` / `owner123` dibuat.
5. Deploy sebagai web app:
   ```bash
   clasp create-deployment --description "v1"
   ```
   Atau dari editor: **Deploy → New deployment → Web app**, *Execute as*: **Me**, *Who has access*: **Anyone**. Salin URL yang berakhiran `/exec`.

### 2. Tampilan (GitHub Pages)
1. Tempel URL `/exec` di `web/js/config.js` (ganti `PASTE_APPS_SCRIPT_EXEC_URL_HERE`).
2. Repo harus **public**. Di GitHub: **Settings → Pages → Source: GitHub Actions**.
3. Push ke branch `main`. Workflow `.github/workflows/pages.yml` akan deploy otomatis ke `https://ajisakty.github.io/aplikasi-loundry/`.

### 3. Setelah online
1. Login sebagai `owner`, **segera ganti password** (ikon akun → Ganti password).
2. Master Data (ikon ⚙️): atur Setting (nama usaha, diskon member, batas hari terlambat), Cabang (kode nota, lebar struk 58/80 mm), Kategori, Barang & harga, lalu buat User kasir per cabang.
3. Di HP: buka situsnya di Chrome → menu ⋮ → **Tambahkan ke layar utama**.

## Cetak struk ke printer thermal Bluetooth (Android)
Dialog cetak browser hanya menampilkan printer WiFi, jadi di Android tombol **Cetak** mengirim struk langsung ke aplikasi **RawBT**, lalu RawBT mencetaknya lewat Bluetooth.
1. Pasang **RawBT** dari Play Store (jika belum ada, tombol Cetak akan membuka Play Store).
2. Buka RawBT → pilih printer Bluetooth (pairing dulu di Setelan Bluetooth Android) → lakukan tes cetak.
3. Di aplikasi: tekan **Cetak**. Struk langsung tercetak (lebar 58/80 mm mengikuti setting cabang). Jika Chrome bertanya, pilih buka dengan RawBT.

Di komputer, tombol **Cetak** tetap membuka struk dan dialog cetak browser.

## Invoice PDF
Tombol **📄 PDF** membuat invoice A4 (kop abu-abu, tabel item minimal 4 baris, total, info pembayaran) langsung di browser
lalu mengunduhnya sebagai `<no nota>.pdf`, tanpa server dan tanpa Google Drive. File bisa dilampirkan manual ke WhatsApp.
- Isi **Master Data → Setting → Info pembayaran** (mis. `Nama : BCA a/n ...` / `No Rek : ...`, satu baris per info). Teks ini tampil di invoice yang belum lunas; invoice lunas menampilkan `LUNAS (metode)`.
- Alamat & telepon cabang tampil di kop bila diisi.
- Template: `web/js/invoice-pdf.js` (library `web/vendor/jspdf.umd.min.js`, dimuat saat tombol PDF pertama kali ditekan).

## Kirim WhatsApp
Tombol **Kirim WA** membuka WhatsApp dengan pesan teks yang sudah terisi. Pesan untuk status Diterima, Selesai, dan Diambil berisi struk (sama dengan struk thermal, huruf monospace). Kasir tinggal menekan kirim. Pesan disusun di browser (`web/js/wa.js`). Pengiriman otomatis tanpa kasir butuh API berbayar (mis. Fonnte / WhatsApp Cloud API).

> Versi lama membuat PDF di Google Drive (folder `Nota Laundry`). Aplikasi tidak lagi memakai Drive dan izin Drive sudah dicabut; folder lama boleh dihapus manual.

## Update aplikasi
- API: `clasp push`, lalu `clasp update-deployment <deploymentId>` (ID dari `clasp list-deployments`) agar URL `/exec` tetap sama.
- Tampilan: push ke `main`.

## Struktur
```
api/        Kode Apps Script (Config, Util, Pricing, Rules, Receipt, Aggregate = logika murni;
            Db, Auth, Setup, Master, Customers, Orders, Invoice, Dashboard, Main = server)
web/        Frontend statis (Alpine.js + Tailwind); escpos.js = struk thermal & teks WA, wa.js = pesan WA,
            invoice-pdf.js = invoice PDF A4, vendor/ = jsPDF
tests/      Tes Node (node --test) + mock Apps Script
dev/        Server lokal untuk mencoba tanpa Google
docs/       Desain dan rencana
```
