/** Pelanggan (dipakai bersama semua cabang). */

function customerOut_(c) {
  var o = strip_(c);
  o.no_wa = String(o.no_wa);
  o.is_member = isTrue_(o.is_member);
  return o;
}

function apiSearchCustomers(token, p) {
  requireUser_(token);
  var q = String((p && p.q) || '').trim().toLowerCase();
  var qDigits = q.replace(/\D/g, '');
  var waQ = qDigits.indexOf('0') === 0 ? '62' + qDigits.slice(1) : qDigits;
  var rows = dbAll('Customers').filter(function (c) {
    if (!q) return true;
    return String(c.nama).toLowerCase().indexOf(q) >= 0 ||
      (waQ.length >= 3 && String(c.no_wa).indexOf(waQ) >= 0);
  });
  return rows.slice(-20).reverse().map(customerOut_);
}

function apiSaveCustomer(token, p) {
  var u = requireUser_(token);
  var nama = req_(p.nama, 'Nama wajib diisi');
  var wa = normalizeWa(p.no_wa);
  var dup = dbAll('Customers').filter(function (c) { return String(c.no_wa) === wa && c.customer_id !== p.customer_id; });
  if (dup.length) throw new Error('Nomor WA sudah terdaftar atas nama ' + dup[0].nama);
  var existing = p.customer_id ? dbFind('Customers', p.customer_id) : null;
  var member = u.role === ROLES.OWNER ? isTrue_(p.is_member) : (existing ? isTrue_(existing.is_member) : false);
  var saved = existing
    ? dbUpdate('Customers', existing.customer_id, { nama: nama, no_wa: wa, alamat: p.alamat || '', is_member: member })
    : dbInsert('Customers', { nama: nama, no_wa: wa, alamat: p.alamat || '', is_member: member,
        created_branch_id: u.branch_id, created_at: new Date().toISOString() });
  return customerOut_(saved);
}

function apiDeleteCustomer(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    if (!dbFind('Customers', p.customer_id)) throw new Error('Pelanggan tidak ditemukan');
    var n = dbAll('Orders').filter(function (o) { return o.customer_id === p.customer_id; }).length;
    if (n) throw new Error('Tidak bisa dihapus: pelanggan punya ' + n + ' order. Pindahkan ordernya ke pelanggan lain lewat Edit order dulu.');
    dbDelete('Customers', p.customer_id);
    return true;
  });
}
