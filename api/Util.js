/** Utilitas umum. [pure] */
if (typeof require !== 'undefined') { var TZ = require('./Config.js').TZ; }

/** "2,5" -> 2.5; kosong/teks -> NaN. */
function parseNumber(v) {
  if (typeof v === 'number') return v;
  var s = String(v == null ? '' : v).trim().replace(',', '.');
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** Nomor WA -> format 62xxxxxxxx. */
function normalizeWa(s) {
  var d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.indexOf('62') === 0) { /* sudah benar */ }
  else if (d.indexOf('0') === 0) d = '62' + d.slice(1);
  else if (d.indexOf('8') === 0) d = '62' + d;
  if (d.length < 10 || d.length > 15) throw new Error('Nomor WA tidak valid');
  return d;
}

function formatRupiah(n) {
  var v = Math.round(Number(n) || 0);
  var neg = v < 0;
  var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-Rp ' : 'Rp ') + s;
}

function fmtDate_(d, pattern) {
  if (typeof Utilities !== 'undefined') return Utilities.formatDate(d, TZ, pattern);
  var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(d).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
  return pattern === 'yyyyMMdd' ? p.year + p.month + p.day : p.year + '-' + p.month + '-' + p.day;
}

/** Tanggal WIB 'YYYYMMDD'. */
function dateKey(d) { return fmtDate_(new Date(d), 'yyyyMMdd'); }

/** Tanggal WIB 'YYYY-MM-DD'. */
function dateIso(d) { return fmtDate_(new Date(d), 'yyyy-MM-dd'); }

if (typeof module !== 'undefined') {
  module.exports = { parseNumber, normalizeWa, formatRupiah, dateKey, dateIso };
}
