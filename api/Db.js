/** Repositori Google Sheets: baris 1 = header, kolom pertama = id. */

var DB_MEMO_ = {};

function dbReset_() { DB_MEMO_ = {}; }

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Sheet ' + name + ' belum ada, jalankan setup()');
  return sh;
}

function cellOut_(v) {
  return v instanceof Date ? v.toISOString() : v;
}

/** Semua baris sebagai objek (dengan _row = nomor baris). */
function dbAll(name) {
  if (DB_MEMO_[name]) return DB_MEMO_[name];
  var values = sheet_(name).getDataRange().getValues();
  var head = SHEETS[name];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === '' || values[i][0] == null) continue;
    var o = { _row: i + 1 };
    for (var j = 0; j < head.length; j++) o[head[j]] = cellOut_(values[i][j] === undefined ? '' : values[i][j]);
    rows.push(o);
  }
  DB_MEMO_[name] = rows;
  return rows;
}

function dbFind(name, id) {
  var key = SHEETS[name][0];
  var rows = dbAll(name);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][key]) === String(id)) return rows[i];
  return null;
}

function toRow_(name, obj) {
  return SHEETS[name].map(function (c) { return obj[c] === undefined || obj[c] === null ? '' : obj[c]; });
}

function strip_(o) {
  var c = {};
  Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k]; });
  return c;
}

function dbInsert(name, obj) {
  var key = SHEETS[name][0];
  var o = strip_(obj);
  if (!o[key]) o[key] = Utilities.getUuid();
  sheet_(name).appendRow(toRow_(name, o));
  delete DB_MEMO_[name];
  return o;
}

/** Sisipkan banyak baris sekaligus (satu panggilan ke Sheets). */
function dbInsertMany(name, list) {
  if (!list.length) return [];
  var key = SHEETS[name][0];
  var sh = sheet_(name);
  var objs = list.map(function (x) { var o = strip_(x); if (!o[key]) o[key] = Utilities.getUuid(); return o; });
  var start = Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(start, 1, objs.length, SHEETS[name].length).setValues(objs.map(function (o) { return toRow_(name, o); }));
  delete DB_MEMO_[name];
  return objs;
}

function dbUpdate(name, id, patch) {
  var cur = dbFind(name, id);
  if (!cur) throw new Error('Data tidak ditemukan');
  var next = strip_(cur);
  Object.keys(patch).forEach(function (k) {
    if (k !== SHEETS[name][0] && SHEETS[name].indexOf(k) >= 0) next[k] = patch[k];
  });
  sheet_(name).getRange(cur._row, 1, 1, SHEETS[name].length).setValues([toRow_(name, next)]);
  delete DB_MEMO_[name];
  return next;
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { dbReset_(); return fn(); } finally { lock.releaseLock(); }
}

function getSettings() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('settings');
  if (hit) return JSON.parse(hit);
  var s = {};
  dbAll('Settings').forEach(function (r) { s[r.key] = r.value; });
  cache.put('settings', JSON.stringify(s), 600);
  return s;
}

function saveSettings_(obj) {
  Object.keys(obj).forEach(function (k) {
    if (dbFind('Settings', k)) dbUpdate('Settings', k, { value: obj[k] });
    else dbInsert('Settings', { key: k, value: obj[k] });
  });
  CacheService.getScriptCache().remove('settings');
}

function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
