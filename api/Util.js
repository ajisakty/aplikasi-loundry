/** Utilitas umum. [pure] */
if (typeof require !== 'undefined') { var TZ = require('./Config.js').TZ; }

/** "2,5" -> 2.5; kosong/teks -> NaN. */
function parseNumber(v) {
  if (typeof v === 'number') return v;
  var s = String(v == null ? '' : v).trim().replace(',', '.');
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** Uang: titik = pemisah ribuan ("15.000" -> 15000), koma = desimal. */
function parseMoney(v) {
  if (typeof v === 'number') return v;
  return parseNumber(String(v == null ? '' : v).trim().replace(/\./g, ''));
}

/** Nomor WA -> format 62xxxxxxxx. */
function normalizeWa(s) {
  var d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.indexOf('620') === 0) d = '62' + d.slice(3);
  else if (d.indexOf('62') === 0) { /* sudah benar */ }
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
  var p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
  return pattern.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
    .replace('HH', p.hour).replace('mm', p.minute);
}

/** Tanggal WIB 'YYYYMMDD'. */
function dateKey(d) { return fmtDate_(new Date(d), 'yyyyMMdd'); }

/** Tanggal WIB 'YYYY-MM-DD'. */
function dateIso(d) { return fmtDate_(new Date(d), 'yyyy-MM-dd'); }

/** 'dd/MM/yyyy HH:mm' (WIB). */
function dateTimeId(d) { return fmtDate_(new Date(d), 'dd/MM/yyyy HH:mm'); }

/** 'dd/MM/yyyy' (WIB). */
function dateId(d) { return fmtDate_(new Date(d), 'dd/MM/yyyy'); }

/** Angka format Indonesia: 2.5 -> '2,5', 10000 -> '10.000'. */
function numId(n) {
  var v = Math.round(Number(n) * 100) / 100;
  var parts = String(Math.abs(v)).split('.');
  return (v < 0 ? '-' : '') + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (parts[1] ? ',' + parts[1] : '');
}

if (typeof module !== 'undefined') {
  module.exports = { parseMoney, parseNumber, normalizeWa, formatRupiah, dateKey, dateIso, dateTimeId, dateId, numId };
}
