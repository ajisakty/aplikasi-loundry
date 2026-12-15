/** Aturan nota, status, dan keterlambatan. [pure] */
if (typeof require !== 'undefined') {
  var STATUS = require('./Config.js').STATUS;
  var dateIso = require('./Util.js').dateIso;
}

/** Nomor nota berikutnya: {kode}-{YYYYMMDD}-{NNN}. */
function nextNota(kodeNota, dateKeyStr, existingNotas) {
  var prefix = kodeNota + '-' + dateKeyStr + '-';
  var max = (existingNotas || []).reduce(function (m, n) {
    n = String(n);
    return n.indexOf(prefix) === 0 ? Math.max(m, parseInt(n.slice(prefix.length), 10) || 0) : m;
  }, 0);
  return prefix + ('00' + (max + 1)).slice(-3);
}

/** Status hanya boleh maju satu langkah; DIAMBIL butuh LUNAS. */
function canTransition(from, to, statusBayar) {
  var i = STATUS.indexOf(from), j = STATUS.indexOf(to);
  if (i < 0 || j < 0 || j !== i + 1) return { ok: false, reason: 'Status tidak bisa diubah dari ' + from + ' ke ' + to };
  if (to === 'DIAMBIL' && statusBayar !== 'LUNAS') return { ok: false, reason: 'Order belum lunas' };
  return { ok: true };
}

/** Selisih hari kalender (WIB) antara dua waktu. */
function daysSince(fromDate, now) {
  var a = Date.parse(dateIso(fromDate)), b = Date.parse(dateIso(now));
  return Math.round((b - a) / 86400000);
}

function isOverdue(order, now, batasHari) {
  if (order.status !== 'SELESAI' || !order.tgl_selesai) return false;
  return daysSince(order.tgl_selesai, now) > Number(batasHari);
}

if (typeof module !== 'undefined') module.exports = { nextNota, canTransition, daysSince, isOverdue };
