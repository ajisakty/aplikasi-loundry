/** Master data: cabang, user, kategori, barang, setting. Tulis hanya OWNER. */

function req_(v, msg) {
  if (v === undefined || v === null || String(v).trim() === '') throw new Error(msg);
  return String(v).trim();
}

function bool_(v) { return v === undefined ? true : isTrue_(v); }

function apiBootstrap(token) {
  var u = requireUser_(token);
  var owner = u.role === ROLES.OWNER;
  var clean = function (r) { var c = strip_(r); return c; };
  var settings = getSettings();
  return {
    user: u,
    settings: settings,
    branches: dbAll('Branches').filter(function (b) { return owner || b.branch_id === u.branch_id; }).map(clean),
    categories: dbAll('Categories').filter(function (c) { return owner || isTrue_(c.aktif); }).map(clean),
    items: dbAll('Items').filter(function (i) { return owner || isTrue_(i.aktif); }).map(clean)
  };
}

function upsert_(sheet, obj) {
  var key = SHEETS[sheet][0];
  return obj[key] && dbFind(sheet, obj[key]) ? dbUpdate(sheet, obj[key], obj) : dbInsert(sheet, obj);
}

function apiSaveBranch(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  var kode = req_(p.kode_nota, 'Kode nota wajib diisi').toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(kode)) throw new Error('Kode nota 2-6 huruf/angka');
  var dup = dbAll('Branches').filter(function (b) { return b.kode_nota === kode && b.branch_id !== p.branch_id; });
  if (dup.length) throw new Error('Kode nota sudah dipakai');
  var lebar = Number(p.lebar_struk || 58);
  if (lebar !== 58 && lebar !== 80) throw new Error('Lebar struk harus 58 atau 80');
  return strip_(upsert_('Branches', {
    branch_id: p.branch_id, nama: req_(p.nama, 'Nama cabang wajib diisi'), alamat: p.alamat || '',
    telp: p.telp || '', kode_nota: kode, lebar_struk: lebar, aktif: bool_(p.aktif)
  }));
}

function apiListUsers(token) {
  requireUser_(token, [ROLES.OWNER]);
  return dbAll('Users').map(publicUserWithStatus_);
}

function publicUserWithStatus_(u) {
  var p = publicUser_(u);
  p.aktif = isTrue_(u.aktif);
  return p;
}

function apiSaveUser(token, p) {
  var me = requireUser_(token, [ROLES.OWNER]);
  var username = req_(p.username, 'Username wajib diisi').toLowerCase();
  if (!/^[a-z0-9._]{3,30}$/.test(username)) throw new Error('Username 3-30 huruf kecil/angka');
  var dup = dbAll('Users').filter(function (x) { return String(x.username).toLowerCase() === username && x.user_id !== p.user_id; });
  if (dup.length) throw new Error('Username sudah dipakai');
  if ([ROLES.OWNER, ROLES.KASIR].indexOf(p.role) < 0) throw new Error('Role tidak valid');
  if (!dbFind('Branches', p.branch_id)) throw new Error('Cabang tidak ditemukan');
  var aktif = bool_(p.aktif);
  if (p.user_id === me.user_id && (!aktif || p.role !== ROLES.OWNER)) {
    throw new Error('Tidak bisa menonaktifkan atau menurunkan role akun sendiri');
  }
  var existing = p.user_id && dbFind('Users', p.user_id);
  if (!existing && !p.password) throw new Error('Password minimal 6 karakter');
  if (p.password && String(p.password).length < 6) throw new Error('Password minimal 6 karakter');
  var saved = upsert_('Users', {
    user_id: existing ? p.user_id : undefined, username: username, nama: req_(p.nama, 'Nama wajib diisi'),
    role: p.role, branch_id: p.branch_id, aktif: aktif
  });
  if (p.password) setPassword_(saved.user_id, p.password);
  return publicUserWithStatus_(dbFind('Users', saved.user_id));
}

function apiSaveCategory(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return strip_(upsert_('Categories', {
    category_id: p.category_id, nama: req_(p.nama, 'Nama kategori wajib diisi'), aktif: bool_(p.aktif)
  }));
}

function apiSaveItem(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  if (!dbFind('Categories', p.category_id)) throw new Error('Kategori tidak ditemukan');
  if (SATUAN.indexOf(p.satuan) < 0) throw new Error('Satuan tidak valid');
  var hs = parseMoney(p.harga_standar), he = parseMoney(p.harga_express);
  if (!(hs > 0) || !(he > 0)) throw new Error('Harga harus lebih dari 0');
  var es = parseNumber(p.est_hari_standar), ee = parseNumber(p.est_hari_express);
  if (!(es >= 0) || !(ee >= 0)) throw new Error('Estimasi hari tidak valid');
  return strip_(upsert_('Items', {
    item_id: p.item_id, category_id: p.category_id, nama: req_(p.nama, 'Nama barang wajib diisi'),
    satuan: p.satuan, harga_standar: hs, harga_express: he,
    est_hari_standar: Math.round(es), est_hari_express: Math.round(ee), aktif: bool_(p.aktif)
  }));
}

function apiSaveSettings(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  var out = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { if (p[k] !== undefined) out[k] = p[k]; });
  if (out.batas_hari_terlambat !== undefined) {
    var b = parseNumber(out.batas_hari_terlambat);
    if (!(b >= 1)) throw new Error('Batas hari terlambat minimal 1');
    out.batas_hari_terlambat = Math.round(b);
  }
  if (out.diskon_member_persen !== undefined) {
    var d = parseNumber(out.diskon_member_persen);
    if (!(d >= 0 && d <= 100)) throw new Error('Diskon member harus 0-100%');
    out.diskon_member_persen = d;
  }
  saveSettings_(out);
  return getSettings();
}

/** Tolak hapus bila data masih dipakai; sarankan nonaktifkan. */
function refuseIfUsed_(count, what) {
  if (count) throw new Error('Tidak bisa dihapus: masih dipakai ' + count + ' ' + what + '. Nonaktifkan saja.');
}

function countWhere_(sheet, field, id) {
  return dbAll(sheet).filter(function (r) { return String(r[field]) === String(id); }).length;
}

function apiDeleteBranch(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    if (!dbFind('Branches', p.branch_id)) throw new Error('Cabang tidak ditemukan');
    refuseIfUsed_(countWhere_('Orders', 'branch_id', p.branch_id), 'order');
    refuseIfUsed_(countWhere_('Users', 'branch_id', p.branch_id), 'user');
    dbDelete('Branches', p.branch_id);
    return true;
  });
}

function apiDeleteUser(token, p) {
  var me = requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    if (p.user_id === me.user_id) throw new Error('Tidak bisa menghapus akun sendiri');
    if (!dbFind('Users', p.user_id)) throw new Error('User tidak ditemukan');
    refuseIfUsed_(countWhere_('Orders', 'kasir_id', p.user_id), 'order');
    dbDelete('Users', p.user_id);
    return true;
  });
}

function apiDeleteCategory(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    if (!dbFind('Categories', p.category_id)) throw new Error('Kategori tidak ditemukan');
    refuseIfUsed_(countWhere_('Items', 'category_id', p.category_id), 'barang');
    dbDelete('Categories', p.category_id);
    return true;
  });
}

/** Barang boleh dihapus walau pernah dipakai: baris order menyimpan nama & harga sendiri. */
function apiDeleteItem(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    if (!dbFind('Items', p.item_id)) throw new Error('Barang tidak ditemukan');
    dbDelete('Items', p.item_id);
    return true;
  });
}
