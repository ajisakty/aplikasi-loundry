/** Ringkasan dashboard. [pure] */
if (typeof require !== 'undefined') {
  var dateIso = require('./Util.js').dateIso;
  var isOverdue = require('./Rules.js').isOverdue;
  var STATUS = require('./Config.js').STATUS;
}

/**
 * orders: baris Orders; opt: {from:'YYYY-MM-DD', to:'YYYY-MM-DD', now:Date, batasHari:number}
 * omzet = total order LUNAS menurut tanggal bayar; per_status & jumlah_order = order masuk dalam rentang;
 * belum_lunas & terlambat = semua order saat ini.
 */
function summarize(orders, opt) {
  var from = opt.from, to = opt.to;
  var start = Date.parse(from), end = Date.parse(to);
  if (isNaN(start) || isNaN(end) || start > end) throw new Error('Rentang tanggal tidak valid');
  var days = Math.round((end - start) / 86400000) + 1;
  if (days > 92) throw new Error('Rentang tanggal maksimal 92 hari');
  var today = dateIso(opt.now);
  var harian = {}, list = [];
  for (var i = 0; i < days; i++) {
    var d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    harian[d] = 0; list.push(d);
  }
  var r = { omzet_hari_ini: 0, omzet_periode: 0, jumlah_order: 0, per_status: {},
    belum_lunas: { jumlah: 0, nominal: 0 }, terlambat: 0, harian: [] };
  STATUS.forEach(function (s) { r.per_status[s] = 0; });
  orders.forEach(function (o) {
    var total = Number(o.total) || 0;
    if (o.status_bayar === 'LUNAS' && o.tgl_bayar) {
      var bd = dateIso(o.tgl_bayar);
      if (bd === today) r.omzet_hari_ini += total;
      if (bd >= from && bd <= to) { r.omzet_periode += total; harian[bd] += total; }
    } else {
      r.belum_lunas.jumlah++; r.belum_lunas.nominal += total;
    }
    var md = dateIso(o.tgl_masuk);
    if (md >= from && md <= to) { r.jumlah_order++; r.per_status[o.status]++; }
    if (isOverdue(o, opt.now, opt.batasHari)) r.terlambat++;
  });
  r.harian = list.map(function (d) { return { tanggal: d, omzet: harian[d] }; });
  return r;
}

/** 'YYYY-MM' sebelum/sesudah n bulan. */
function shiftMonth_(key, n) {
  var y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + ('0' + (m + 1)).slice(-2);
}

/**
 * Ringkasan per bulan (WIB). orders sudah difilter cabang; customers difilter di sini (created_branch_id).
 * opt: {now:Date, branchId?:string, months?:number (default 13 = 12 bulan + 1 pembanding)}
 * income = total LUNAS menurut bulan tanggal bayar; belum = order BELUM menurut bulan masuk;
 * pelanggan_baru = pelanggan menurut bulan dibuat. semua = sepanjang waktu.
 */
function summarizeMonths(orders, customers, opt) {
  var n = opt.months || 13;
  var cur = dateIso(opt.now).slice(0, 7);
  var blank = function () { return { income: 0, belum: { jumlah: 0, nominal: 0 }, pelanggan_baru: 0 }; };
  var byMonth = {}, keys = [];
  for (var i = n - 1; i >= 0; i--) { var k = shiftMonth_(cur, -i); keys.push(k); byMonth[k] = blank(); }
  var semua = blank();
  var monthOf = function (v) { return v ? dateIso(v).slice(0, 7) : ''; };
  orders.forEach(function (o) {
    var total = Number(o.total) || 0;
    if (o.status_bayar === 'LUNAS') {
      if (!o.tgl_bayar) return;
      semua.income += total;
      var bm = byMonth[monthOf(o.tgl_bayar)];
      if (bm) bm.income += total;
    } else {
      semua.belum.jumlah++; semua.belum.nominal += total;
      var mm = byMonth[monthOf(o.tgl_masuk)];
      if (mm) { mm.belum.jumlah++; mm.belum.nominal += total; }
    }
  });
  customers.forEach(function (c) {
    if (!c.created_at || (opt.branchId && String(c.created_branch_id) !== String(opt.branchId))) return;
    semua.pelanggan_baru++;
    var cm = byMonth[monthOf(c.created_at)];
    if (cm) cm.pelanggan_baru++;
  });
  return {
    bulan: keys.map(function (k) { var x = byMonth[k]; return { bulan: k, income: x.income, belum: x.belum, pelanggan_baru: x.pelanggan_baru }; }),
    semua: semua
  };
}

if (typeof module !== 'undefined') module.exports = { summarize, summarizeMonths };
