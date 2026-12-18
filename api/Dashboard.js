/** Dashboard & monitoring terlambat diambil. */

function scopedOrders_(user, branchId) {
  var b = branchScope_(user, branchId);
  return dbAll('Orders').filter(function (o) { return !b || o.branch_id === b; });
}

function apiDashboard(token, p) {
  var u = requireUser_(token);
  p = p || {};
  var now = new Date();
  var today = dateIso(now);
  var orders = scopedOrders_(u, p.branch_id);
  var r = summarize(orders, {
    from: p.from || today.slice(0, 8) + '01', to: p.to || today, now: now,
    batasHari: Number(getSettings().batas_hari_terlambat) || 7
  });
  // Ringkasan bulanan (income, belum dibayar, pelanggan baru) — dari kolom yang sudah ada, tanpa sheet baru.
  r.bulanan = summarizeMonths(orders, dbAll('Customers'), { now: now, branchId: branchScope_(u, p.branch_id) });
  return r;
}

function apiOverdue(token, p) {
  var u = requireUser_(token);
  var now = new Date();
  var batas = Number(getSettings().batas_hari_terlambat) || 7;
  var custs = {}, branches = {};
  dbAll('Customers').forEach(function (c) { custs[c.customer_id] = c; });
  dbAll('Branches').forEach(function (b) { branches[b.branch_id] = b; });
  return scopedOrders_(u, (p || {}).branch_id)
    .filter(function (o) { return isOverdue(o, now, batas); })
    .map(function (o) {
      var x = orderOut_(o);
      var c = custs[o.customer_id] || { nama: '-', no_wa: '' };
      x.customer_nama = c.nama;
      x.customer_wa = String(c.no_wa);
      x.branch_nama = (branches[o.branch_id] || {}).nama || '-';
      return { order: x, hari_terlambat: daysSince(o.tgl_selesai, now) };
    })
    .sort(function (a, b) { return b.hari_terlambat - a.hari_terlambat; });
}
