# Aplikasi Laundry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app laundry multi-cabang (Owner/Kasir) di Google Apps Script dengan Google Sheets sebagai database: master harga, pelanggan, order, status + WA, monitoring terlambat diambil, nota thermal/PDF, dashboard.

**Architecture:** Satu web app Apps Script (SPA). Backend `.js` (clasp) dibagi per tanggung jawab; logika murni (harga, nomor nota, status, WA, agregasi) ada di file "pure" tanpa API Google sehingga bisa dites di Node. Frontend satu `Index.html` + partial, Alpine.js + Tailwind CDN, memanggil fungsi `api*` lewat `google.script.run`. Semua otorisasi di server.

**Tech Stack:** Google Apps Script (V8), Google Sheets, Drive, clasp 2.x, Node.js LTS (`node --test`, tanpa dependency), Alpine.js 3.14.1, Tailwind CSS Play CDN 3.4.x, RawBT (Android) untuk cetak thermal.

**Spec:** `docs/superpowers/specs/2026-12-15-aplikasi-laundry-design.md`

## Global Constraints
- Zona waktu `Asia/Jakarta` (di `appsscript.json` dan semua format tanggal `yyyy-MM-dd` / `yyyyMMdd`).
- Role persis: `OWNER`, `KASIR`. Status persis: `DITERIMA`, `PROSES`, `SELESAI`, `DIAMBIL`. Satuan: `KG`, `METER`, `PCS`. Layanan: `STANDAR`, `EXPRESS`. Status bayar: `LUNAS`, `BELUM`. Metode: `TUNAI`, `TRANSFER`, `QRIS`.
- Nama sheet & kolom persis seperti tabel skema di spec.
- Nomor nota: `{kode_nota}-{YYYYMMDD}-{NNN}` urut per cabang per hari, dibuat di dalam `LockService`.
- Default setting: `batas_hari_terlambat = 7`.
- Setiap fungsi `api*` memanggil `requireUser_(token, roles)` dulu; KASIR selalu dipaksa ke `user.branch_id` (parameter branch dari client diabaikan).
- Harga dihitung ulang di server; item order menyimpan snapshot `nama_item`, `satuan`, `harga_satuan`.
- Semua UI berbahasa Indonesia, mobile-first (lebar 360px tanpa scroll horizontal).
- WA via `https://wa.me/<62…>?text=<urlencoded>`; tidak ada API berbayar.
- File pure diakhiri guard: `if (typeof module !== 'undefined') module.exports = { ... };`

## Review Focus
1. Input desimal pakai koma dari keyboard HP (`"2,5"` kg) → dibaca 2.5; nilai ≤ 0 atau kosong ditolak dengan pesan jelas.
2. Nomor WA diketik `0812…`, `+62 812-…`, `812…` → dinormalisasi ke `62812…`; nomor < 9 digit ditolak.
3. Dua kasir cabang sama menyimpan order bersamaan → nomor nota tetap unik.
4. KASIR mengirim `branch_id` cabang lain atau memanggil fungsi Master → ditolak/diabaikan di server.
5. Batas hari (nota harian, terlambat 7 hari) dihitung di zona Asia/Jakarta, bukan UTC — order jam 00:30 WIB masuk tanggal hari itu.

---

## File Structure
```
.clasp.json, package.json (script "test": "node --test tests/")
src/appsscript.json        manifest: timeZone, webapp executeAs USER_DEPLOYING, access ANYONE_ANONYMOUS
src/Config.js        [pure] konstanta enum, SHEETS {nama: [kolom...]}
src/Util.js          [pure] parseNumber, normalizeWa, formatRupiah, dateKey
src/Pricing.js       [pure] calcLine, calcOrder, estimateDone
src/Rules.js         [pure] nextNota, canTransition, isOverdue, daysSince
src/Notify.js        [pure] buildWaMessage, waLink
src/Aggregate.js     [pure] summarize (dashboard)
src/Db.js            repositori Sheets + lock + cache
src/Auth.js          hash, login, sesi, requireUser_
src/Setup.js         setup() buat sheet + owner awal
src/Master.js        api master (OWNER)
src/Customers.js     api pelanggan
src/Orders.js        api order & status & bayar
src/Invoice.js       receipt HTML + PDF
src/Dashboard.js     api dashboard & overdue
src/Main.js          doGet, include
src/Index.html, Css.html, App.js.html
src/ViewLogin.html, ViewOrderNew.html, ViewOrders.html, ViewMonitoring.html,
src/ViewCustomers.html, ViewDashboard.html, ViewMaster.html, Receipt.html
tests/util.test.js, pricing.test.js, rules.test.js, notify.test.js, aggregate.test.js
```
Tests Node meng-`require('../src/X.js')`. File pure yang butuh konstanta lain memakai `typeof require !== 'undefined' ? require('./Config.js') : globalThis` pola yang sama di semua file pure.

---

### Task 1: Setup proyek, konstanta & util

**Files:** Create `.gitignore`, `package.json`, `.clasp.json`, `src/appsscript.json`, `src/Config.js`, `src/Util.js`, `tests/util.test.js`

**Interfaces — Produces:**
- `ROLES, STATUS (array berurutan), SATUAN, LAYANAN, STATUS_BAYAR, METODE`, `SHEETS: {Settings:[...], Branches:[...], ...}` sesuai spec.
- `parseNumber(v: string|number) -> number|NaN` (koma → titik, trim).
- `normalizeWa(s: string) -> string` (hanya digit, `0…`→`62…`, `8…`→`628…`; throw `Error('Nomor WA tidak valid')` jika < 9 digit setelah normalisasi).
- `formatRupiah(n: number) -> string` → `"Rp 12.500"`.
- `dateKey(d: Date, tz='Asia/Jakarta') -> 'YYYYMMDD'` (pakai `Intl.DateTimeFormat` agar jalan di Node & V8).

- [ ] **Step 1:** Prasyarat (user): install Node.js LTS, `npm i -g @google/clasp`, `clasp login`, aktifkan Apps Script API di script.google.com/home/usersettings. `git init`. Buat spreadsheet kosong, lalu `clasp create --type sheets --title "Aplikasi Laundry" --rootDir src`.
- [ ] **Step 2: Failing tests** `tests/util.test.js`:
  - `parseNumber("2,5") === 2.5`, `parseNumber(" 3 ") === 3`, `isNaN(parseNumber("abc"))`.
  - `normalizeWa("0812-3456-789") === "628123456789"`, `normalizeWa("+62 812 3456 789") === "628123456789"`, `normalizeWa("8123456789") === "628123456789"`, `throws(() => normalizeWa("0812"))`.
  - `formatRupiah(12500) === "Rp 12.500"`.
  - `dateKey(new Date("2026-12-14T17:30:00Z")) === "20261215"` (00:30 WIB).
- [ ] **Step 3:** `npm test` → FAIL (module not found).
- [ ] **Step 4:** Implement Config.js & Util.js; `appsscript.json` dengan `"timeZone":"Asia/Jakarta","runtimeVersion":"V8","webapp":{"executeAs":"USER_DEPLOYING","access":"ANYONE_ANONYMOUS"}`.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: project setup, config and utils`.

### Task 2: Perhitungan harga

**Files:** Create `src/Pricing.js`, `tests/pricing.test.js`

**Interfaces — Produces:**
- `calcLine(item, input, layanan) -> {item_id, nama_item, satuan, qty, panjang, lebar, harga_satuan, subtotal}`; `item` = baris Items; `input` = `{qty?, panjang?, lebar?}` (string/number, lewat `parseNumber`). KG/PCS: `subtotal = qty × harga`; METER: `qty = panjang × lebar` (dibulatkan 2 desimal), `subtotal = qty × harga`. Harga = `harga_express` jika `EXPRESS`. Throw `Error('Jumlah harus lebih dari 0')` jika ≤0/NaN. `subtotal` dibulatkan `Math.round`.
- `calcOrder(lines, isMember, diskonPersen) -> {subtotal, diskon_persen, diskon_rp, total}`; `diskon_rp = Math.round(subtotal × persen / 100)` hanya jika member.
- `estimateDone(tglMasuk: Date, items, layanan) -> Date` = tgl + max(est_hari_standar|express).

- [ ] **Step 1: Failing tests:** item KG harga 7000/express 10000: `calcLine(kg,{qty:"2,5"},'STANDAR').subtotal === 17500`, EXPRESS → 25000. Item METER 15000: `{panjang:2,lebar:1.5}` → `qty 3`, `subtotal 45000`. PCS qty 3 × 20000 = 60000. `throws` untuk qty `"0"`, `""`, `-1`, dan METER lebar kosong. `calcOrder([{subtotal:100000}], true, 10)` → `{subtotal:100000,diskon_persen:10,diskon_rp:10000,total:90000}`; non-member → diskon 0. `estimateDone` dengan est 3 & 2 hari standar → +3 hari.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: pricing calculation`.

### Task 3: Aturan nota, status, terlambat & pesan WA

**Files:** Create `src/Rules.js`, `src/Notify.js`, `tests/rules.test.js`, `tests/notify.test.js`

**Interfaces — Produces:**
- `nextNota(kodeNota, dateKeyStr, existingNotas: string[]) -> string` — ambil urut maksimum dengan prefix `${kode}-${date}-`, +1, pad 3.
- `canTransition(from, to, statusBayar) -> {ok: boolean, reason?: string}` — hanya ke status berikutnya; `DIAMBIL` saat `BELUM` → `{ok:false, reason:'Order belum lunas'}`.
- `daysSince(fromDate, now) -> number` (hari kalender WIB) dan `isOverdue(order, now, batasHari) -> boolean` (status `SELESAI` dan `daysSince(tgl_selesai) > batasHari`).
- `buildWaMessage(event: 'DITERIMA'|'PROSES'|'SELESAI'|'DIAMBIL'|'PENGINGAT', ctx: {nama_usaha, cabang, no_nota, nama, total, status_bayar, estimasi_selesai, pdf_url?, hari_terlambat?}) -> string` dan `waLink(noWa, text) -> string`.

- [ ] **Step 1: Failing tests:** `nextNota('CB1','20261215',[]) === 'CB1-20261215-001'`; dengan `['CB1-20261215-009','CB2-20261215-020']` → `-010`. `canTransition('DITERIMA','PROSES','BELUM').ok === true`; `('DITERIMA','SELESAI',…).ok === false`; `('SELESAI','DIAMBIL','BELUM')` → reason `'Order belum lunas'`; `('DIAMBIL','DIAMBIL')` false. `isOverdue` SELESAI 8 hari lalu batas 7 → true, 7 hari → false, status DIAMBIL → false. `buildWaMessage('SELESAI',ctx)` mengandung `no_nota`, `"Rp "` total, dan `pdf_url`; `PENGINGAT` mengandung jumlah hari. `waLink('628123',"a b&c") === 'https://wa.me/628123?text=a%20b%26c'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: nota numbering, status rules, WA messages`.

### Task 4: Db, Auth, Setup, doGet & login (Apps Script)

**Files:** Create `src/Db.js`, `src/Auth.js`, `src/Setup.js`, `src/Main.js`, `src/Index.html`, `src/Css.html`, `src/App.js.html`, `src/ViewLogin.html`

**Interfaces — Produces:**
- Db: `dbAll(sheet) -> object[]`, `dbFind(sheet, id) -> object|null` (kolom pertama = id), `dbInsert(sheet, obj) -> obj` (id = `Utilities.getUuid()` jika kosong), `dbUpdate(sheet, id, patch) -> obj`, `withLock(fn)` (`LockService.getScriptLock().waitLock(20000)`), `getSettings() -> {key:value}` (cache 10 menit, dibersihkan saat simpan).
- Auth: `hashPassword(pw, salt) -> hex` (SHA-256), `apiLogin(username, password) -> {token, user:{user_id,nama,role,branch_id}}`, `apiLogout(token)`, `requireUser_(token, roles?) -> user` (throw `Error('Sesi habis, silakan login ulang')` / `Error('Akses ditolak')`), sesi di `CacheService.getScriptCache()` TTL 8 jam (21600 maks → simpan 6 jam, perpanjang tiap panggilan).
- `branchScope_(user, requestedBranchId) -> branchId|null` — KASIR → `user.branch_id`; OWNER → requested atau `null` (= semua).
- `setup()` — membuat semua sheet dari `SHEETS` (lewati yang sudah ada), Settings default, cabang `CB1` "Cabang 1", user `owner` / password `owner123` (wajib diganti).
- `doGet()` render `Index`; `include(name)`.
- Frontend: store Alpine global `app` {token (sessionStorage), user, route}, helper `call(fnName, ...args) -> Promise` membungkus `google.script.run` dan auto-logout saat pesan "Sesi habis".

- [ ] **Step 1:** Implement file di atas; tambah `Tests.gs`-style fungsi `testAuth()` di `src/Setup.js` yang: login owner benar → token; password salah → throw; `requireUser_(token,['OWNER'])` dengan user KASIR → throw `Akses ditolak`; `branchScope_(kasir,'CB2') === kasir.branch_id`.
- [ ] **Step 2:** `clasp push`; jalankan `setup()` lalu `testAuth()` dari editor → log `OK` semua.
- [ ] **Step 3:** `clasp deploy` (deployment test); buka URL di HP → login `owner` berhasil, salah password menampilkan pesan.
- [ ] **Step 4:** Commit `feat: sheets db, auth, setup and login screen`.

### Task 5: Master data (Owner)

**Files:** Create `src/Master.js`, `src/ViewMaster.html`; Modify `src/App.js.html` (route + nav bawah)

**Interfaces — Produces:**
- `apiBootstrap(token) -> {user, settings, branches, categories, items}` (KASIR: branches hanya miliknya; items/categories hanya `aktif`).
- OWNER saja: `apiSaveBranch(token, b)`, `apiSaveUser(token, u)` (password opsional saat edit; di-hash; username unik → `Error('Username sudah dipakai')`), `apiSaveCategory(token, c)`, `apiSaveItem(token, it)` (validasi satuan ∈ SATUAN, harga > 0), `apiSaveSettings(token, obj)`. Hapus = set `aktif=false`.
- ViewMaster: tab Cabang / User / Kategori / Barang & Harga / Setting, list + form modal.

- [ ] **Step 1:** Tambah `testMaster()`: KASIR memanggil `apiSaveItem` → throw `Akses ditolak`; item satuan `'LITER'` → throw; username duplikat → throw.
- [ ] **Step 2:** Implement; `clasp push`; jalankan `testMaster()` → OK.
- [ ] **Step 3:** Manual HP: owner buat cabang CB2, kasir1 (CB1), kasir2 (CB2), kategori, 3 barang (KG, METER, PCS). Login kasir → menu Master tidak tampil.
- [ ] **Step 4:** Commit `feat: master data management`.

### Task 6: Pelanggan

**Files:** Create `src/Customers.js`, `src/ViewCustomers.html`

**Interfaces — Produces:** `apiSearchCustomers(token, q) -> customer[]` (cocok nama atau no_wa, maks 20); `apiSaveCustomer(token, c) -> customer` (`normalizeWa`; no_wa unik → `Error('Nomor WA sudah terdaftar')`; `is_member` hanya bisa diubah OWNER — dari KASIR diabaikan saat edit, default false saat tambah).

- [ ] **Step 1:** `testCustomers()`: simpan `"0812-3456-789"` → tersimpan `628123456789`; simpan lagi nomor sama → throw; KASIR set `is_member:true` → tersimpan false.
- [ ] **Step 2:** Implement + push + jalankan → OK.
- [ ] **Step 3:** Commit `feat: customers`.

### Task 7: Order baru + nota (struk, PDF, WA)

**Files:** Create `src/Orders.js`, `src/Invoice.js`, `src/Receipt.html`, `src/ViewOrderNew.html`

**Interfaces:**
- Consumes: `calcLine`, `calcOrder`, `estimateDone`, `nextNota`, `buildWaMessage`, `waLink`, `withLock`, `branchScope_`.
- Produces: `apiCreateOrder(token, {branch_id?, customer_id, layanan, lines:[{item_id, qty?, panjang?, lebar?}], bayar_sekarang: boolean, metode_bayar?, catatan?}) -> {order, items, wa_url}` — status `DITERIMA`, tulis Orders + OrderItems + StatusLog di dalam satu `withLock`. `apiGetOrder(token, order_id) -> {order, items, customer, branch}` (KASIR cabang lain → `Akses ditolak`). `apiReceiptHtml(token, order_id) -> string` dari template `Receipt.html` (lebar `lebar_struk` mm, font monospace). `apiCreatePdf(token, order_id) -> url` (simpan ke `drive_folder_id`/`YYYY-MM`, sharing ANYONE_WITH_LINK VIEW, simpan `pdf_url`; jika sudah ada kembalikan yang ada).
- ViewOrderNew alur sesuai spec bagian "Layar 2"; layar nota: tombol **Cetak** (`window.print()` pada iframe struk — di Android pilih printer RawBT), **PDF**, **Kirim WA** (buka `wa_url`).

- [ ] **Step 1:** `testOrders()`: buat order oleh kasir1 dengan `branch_id:'CB2'` → tersimpan CB1; dua order berurutan → nota `-001`, `-002`; member diskon 10% → total benar; line qty `"0"` → throw dan tidak ada baris tertulis; `bayar_sekarang:true` tanpa metode → `Error('Pilih metode bayar')`.
- [ ] **Step 2:** Implement + push + jalankan → OK.
- [ ] **Step 3:** Manual HP: input order KG `2,5`, METER 2×1,5, PCS 3; cetak via RawBT ke printer 58mm (teks tidak terpotong); buka PDF dari link WA di HP lain.
- [ ] **Step 4:** Commit `feat: create order, receipt, pdf and WA`.

### Task 8: Daftar order, update status & pembayaran

**Files:** Modify `src/Orders.js`; Create `src/ViewOrders.html`

**Interfaces — Produces:** `apiListOrders(token, {status?, q?, branch_id?}) -> order[]` (join nama pelanggan, urut terbaru, maks 100); `apiUpdateStatus(token, order_id, toStatus, payment?: {metode_bayar}) -> {order, wa_url}` — jika `toStatus='DIAMBIL'` dan `payment` ada, set LUNAS dulu lalu cek `canTransition`; set `tgl_selesai`/`tgl_diambil`; tulis StatusLog. `apiPayOrder(token, order_id, metode) -> order`.

- [ ] **Step 1:** `testStatus()`: lompat DITERIMA→SELESAI → throw; SELESAI→DIAMBIL saat BELUM tanpa payment → throw `Order belum lunas`; dengan payment TUNAI → sukses, status_bayar LUNAS; kasir2 update order CB1 → `Akses ditolak`; StatusLog bertambah 1 per update.
- [ ] **Step 2:** Implement + push + jalankan → OK.
- [ ] **Step 3:** Manual: setelah update muncul tombol "Kirim WA" berisi pesan status yang benar.
- [ ] **Step 4:** Commit `feat: order list, status updates and payment`.

### Task 9: Monitoring terlambat & dashboard

**Files:** Create `src/Aggregate.js`, `tests/aggregate.test.js`, `src/Dashboard.js`, `src/ViewMonitoring.html`, `src/ViewDashboard.html`

**Interfaces — Produces:**
- `summarize(orders, {from, to, now, batasHari}) -> {omzet_hari_ini, omzet_periode, per_status:{DITERIMA,PROSES,SELESAI,DIAMBIL}, belum_lunas:{jumlah, nominal}, terlambat: number, harian:[{tanggal:'YYYY-MM-DD', omzet}]}` — omzet = total order LUNAS berdasarkan `tgl_bayar` dalam rentang.
- `apiOverdue(token, branch_id?) -> [{order, customer, hari_terlambat, wa_url}]` urut hari terlama; `apiDashboard(token, {branch_id?, from, to}) -> summarize(...)` — keduanya lewat `branchScope_`.
- ViewDashboard: kartu angka + grafik batang omzet harian (SVG sederhana), filter cabang hanya tampil untuk OWNER, filter tanggal.

- [ ] **Step 1: Failing tests** `aggregate.test.js`: 3 order (LUNAS 50000 hari ini, LUNAS 30000 kemarin, BELUM 20000) → `omzet_hari_ini 50000`, `omzet_periode 80000`, `belum_lunas {jumlah:1, nominal:20000}`; order SELESAI 8 hari lalu → `terlambat 1`; `harian` berisi tiap tanggal dalam rentang (termasuk yang 0).
- [ ] **Step 2:** `npm test` FAIL → implement → PASS.
- [ ] **Step 3:** Implement Dashboard.js & views; push. Manual: ubah `tgl_selesai` satu order mundur 8 hari di Sheet → muncul di Monitoring dengan tombol pengingat WA; kasir2 hanya melihat CB2; owner pilih "Semua cabang" vs CB1 angka berbeda sesuai.
- [ ] **Step 4:** Commit `feat: overdue monitoring and dashboard`.

### Task 10: Rilis

- [ ] **Step 1:** `npm test` semua PASS; jalankan semua fungsi `test*()` di editor → OK.
- [ ] **Step 2:** `clasp deploy -d "v1"`; tulis `README.md` (setup awal, ganti password owner, pasang RawBT, tambah shortcut ke home screen, cara update deploy).
- [ ] **Step 3:** Commit `docs: readme and v1 deploy`.
