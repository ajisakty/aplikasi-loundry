/** Jalankan setup() sekali dari editor Apps Script. Aman dijalankan ulang. */

function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var cols = SHEETS[name];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    // Kolom teks agar Sheets tidak mengubah nomor WA / tanggal ISO.
    cols.forEach(function (c, i) {
      if (TEXT_COLS.indexOf(c) >= 0) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  });
  dbReset_();
  var cur = {};
  dbAll('Settings').forEach(function (r) { cur[r.key] = true; });
  var missing = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { if (!cur[k]) missing[k] = DEFAULT_SETTINGS[k]; });
  saveSettings_(missing);
  var branch = dbAll('Branches')[0];
  if (!branch) {
    branch = dbInsert('Branches', { nama: 'Cabang 1', alamat: '', telp: '', kode_nota: 'CB1', lebar_struk: 58, aktif: true });
  }
  if (!dbAll('Users').length) {
    var salt = newSalt_();
    dbInsert('Users', { username: 'owner', password_hash: hashPassword('owner123', salt), salt: salt,
      nama: 'Owner', role: ROLES.OWNER, branch_id: branch.branch_id, aktif: true });
  }
  return 'Setup selesai. Login: owner / owner123 (segera ganti password).';
}
