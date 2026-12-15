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

## Cetak struk ke printer thermal (Android)
1. Pasang aplikasi **RawBT** dari Play Store, sambungkan printer Bluetooth.
2. Aktifkan RawBT sebagai *print service* (Setelan Android → Pencetakan).
3. Di aplikasi: tombol **Cetak** membuka struk lalu dialog cetak → pilih printer RawBT.
4. Izinkan pop-up untuk situs ini jika diminta.

## PDF nota
- **Online (Google):** tombol **📄 PDF** membuat file PDF struk di Google Drive (folder `Nota Laundry/YYYY-MM/`, atau folder dari Setting → ID folder Google Drive), bisa dibuka siapa pun yang punya link, lalu membukanya di tab baru. Link yang sama ikut terkirim di pesan WhatsApp. Setelah order dibayar, PDF dibuat ulang agar tertulis LUNAS.
- **Lokal (`npm run dev`):** tidak ada Google Drive, jadi tombol PDF membuka halaman struk dari server lokal (`/dev-files/...`) dengan isi yang sama. Untuk mendapat file PDF: Print → Save as PDF.

## Kirim WhatsApp
Tombol **Kirim WA** membuka WhatsApp dengan pesan yang sudah terisi (status, total, link PDF nota). Kasir tinggal menekan kirim. Pengiriman otomatis tanpa kasir butuh API berbayar (mis. Fonnte / WhatsApp Cloud API); pesan dibuat di `api/Notify.js` sehingga mudah dihubungkan nanti.

## Update aplikasi
- API: `clasp push`, lalu `clasp update-deployment <deploymentId>` (ID dari `clasp list-deployments`) agar URL `/exec` tetap sama.
- Tampilan: push ke `main`.

## Struktur
```
api/        Kode Apps Script (Config, Util, Pricing, Rules, Notify, Receipt, Aggregate = logika murni;
            Db, Auth, Setup, Master, Customers, Orders, Invoice, Dashboard, Main = server)
web/        Frontend statis (Alpine.js + Tailwind)
tests/      Tes Node (node --test) + mock Apps Script
dev/        Server lokal untuk mencoba tanpa Google
docs/       Desain dan rencana
```
