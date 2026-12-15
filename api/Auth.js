/** Login, sesi, dan otorisasi. */

var SESSION_TTL_ = 21600; // 6 jam (maksimum CacheService)
var MAX_FAIL_ = 5;

function hashPassword(pw, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function newSalt_() { return Utilities.getUuid().replace(/-/g, ''); }

function publicUser_(u) {
  return { user_id: u.user_id, username: u.username, nama: u.nama, role: u.role, branch_id: u.branch_id };
}

function apiLogin(token, p) {
  p = p || {};
  var username = String(p.username || '').trim().toLowerCase();
  var cache = CacheService.getScriptCache();
  var failKey = 'fail_' + username;
  var fails = Number(cache.get(failKey) || 0);
  // Tidak dikunci (URL API publik: penguncian bisa dipakai untuk mengunci owner).
  // Setelah beberapa kali gagal, setiap percobaan diperlambat untuk menghambat tebak password.
  if (fails >= MAX_FAIL_) Utilities.sleep(Math.min(5000, 1000 * (fails - MAX_FAIL_ + 1)));
  var u = dbAll('Users').filter(function (x) { return String(x.username).toLowerCase() === username; })[0];
  if (!u || !isTrue_(u.aktif) || hashPassword(String(p.password || ''), u.salt) !== u.password_hash) {
    cache.put(failKey, String(fails + 1), 600);
    throw new Error('Username atau password salah');
  }
  cache.remove(failKey);
  var tk = Utilities.getUuid() + Utilities.getUuid();
  cache.put('sess_' + tk, JSON.stringify({ user_id: u.user_id }), SESSION_TTL_);
  return { token: tk, user: publicUser_(u) };
}

function apiLogout(token) {
  requireUser_(token);
  CacheService.getScriptCache().remove('sess_' + token);
  return true;
}

function apiChangePassword(token, p) {
  var u = requireUser_(token);
  var full = dbFind('Users', u.user_id);
  if (hashPassword(String(p.old_password || ''), full.salt) !== full.password_hash) throw new Error('Password lama salah');
  setPassword_(u.user_id, p.new_password);
  return true;
}

function setPassword_(userId, pw) {
  pw = String(pw || '');
  if (pw.length < 6) throw new Error('Password minimal 6 karakter');
  var salt = newSalt_();
  dbUpdate('Users', userId, { salt: salt, password_hash: hashPassword(pw, salt) });
}

/** Validasi token (+ role); kembalikan user publik. Sesi diperpanjang tiap dipakai. */
function requireUser_(token, roles) {
  var cache = CacheService.getScriptCache();
  var raw = token ? cache.get('sess_' + token) : null;
  var u = raw ? dbFind('Users', JSON.parse(raw).user_id) : null;
  if (!u || !isTrue_(u.aktif)) throw new Error('Sesi habis, silakan login ulang');
  cache.put('sess_' + token, raw, SESSION_TTL_);
  if (roles && roles.indexOf(u.role) < 0) throw new Error('Akses ditolak');
  return publicUser_(u);
}

/** KASIR selalu cabangnya sendiri; OWNER cabang diminta atau null (= semua). */
function branchScope_(user, requestedBranchId) {
  if (user.role === ROLES.KASIR) return user.branch_id;
  return requestedBranchId ? requestedBranchId : null;
}

/** Pastikan user boleh mengakses data cabang tertentu. */
function assertBranch_(user, branchId) {
  if (user.role === ROLES.KASIR && String(branchId) !== String(user.branch_id)) throw new Error('Akses ditolak');
}
