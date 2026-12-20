/** Order: buat, ambil detail, status, pembayaran. */

var ORDER_NUM_ = ['subtotal', 'diskon_persen', 'diskon_rp', 'total'];
var ITEM_NUM_ = ['qty', 'panjang', 'lebar', 'harga_satuan', 'subtotal'];

function numify_(o, fields) {
  var x = strip_(o);
  fields.forEach(function (f) { if (x[f] !== '' && x[f] != null) x[f] = Number(x[f]); });
  return x;
}
function orderOut_(o) { return numify_(o, ORDER_NUM_); }
function itemOut_(i) { return numify_(i, ITEM_NUM_); }

function logStatus_(orderId, status, userId, when) {
  dbInsert('StatusLog', { order_id: orderId, status: status, user_id: userId, waktu: when.toISOString() });
}

function apiCreateOrder(token, p) {
  var u = requireUser_(token);
  var branchId = u.role === ROLES.OWNER ? (p.branch_id || u.branch_id) : u.branch_id;
  var branch = dbFind('Branches', branchId);
  if (!branch || !isTrue_(branch.aktif)) throw new Error('Cabang tidak ditemukan');
  var cust = dbFind('Customers', p.customer_id);
  if (!cust) throw new Error('Pelanggan tidak ditemukan');
  if (LAYANAN.indexOf(p.layanan) < 0) throw new Error('Layanan tidak valid');
  if (!p.lines || !p.lines.length) throw new Error('Minimal satu barang');
  var masters = [];
  var lines = p.lines.map(function (l) {
    var it = dbFind('Items', l.item_id);
    if (!it || !isTrue_(it.aktif)) throw new Error('Barang tidak ditemukan');
    masters.push(it);
    return calcLine(it, l, p.layanan);
  });
  var tot = calcOrder(lines, isTrue_(cust.is_member), getSettings().diskon_member_persen);
  var bayar = p.bayar_sekarang === true;
  if (bayar && METODE.indexOf(p.metode_bayar) < 0) throw new Error('Pilih metode bayar');
  var now = new Date();

  return withLock(function () {
    var notas = dbAll('Orders').filter(function (o) { return o.branch_id === branchId; })
      .map(function (o) { return o.no_nota; });
    var order = dbInsert('Orders', {
      no_nota: nextNota(branch.kode_nota, dateKey(now), notas),
      branch_id: branchId, customer_id: cust.customer_id, kasir_id: u.user_id, layanan: p.layanan,
      tgl_masuk: now.toISOString(), estimasi_selesai: estimateDone(now, masters, p.layanan).toISOString(),
      subtotal: tot.subtotal, diskon_persen: tot.diskon_persen, diskon_rp: tot.diskon_rp, total: tot.total,
      status: 'DITERIMA', tgl_selesai: '', tgl_diambil: '',
      status_bayar: bayar ? STATUS_BAYAR.LUNAS : STATUS_BAYAR.BELUM,
      metode_bayar: bayar ? p.metode_bayar : '', tgl_bayar: bayar ? now.toISOString() : '',
      catatan: String(p.catatan || '').slice(0, 500), pdf_url: ''
    });
    var saved = dbInsertMany('OrderItems', lines.map(function (l) {
      return Object.assign({ order_id: order.order_id }, l);
    }));
    logStatus_(order.order_id, 'DITERIMA', u.user_id, now);
    return { order: orderOut_(order), items: saved.map(itemOut_) };
  });
}

/** Detail lengkap order + cek akses cabang. */
function orderFull_(user, orderId) {
  var o = dbFind('Orders', orderId);
  if (!o) throw new Error('Order tidak ditemukan');
  assertBranch_(user, o.branch_id);
  var kasir = dbFind('Users', o.kasir_id);
  return {
    order: orderOut_(o),
    items: dbAll('OrderItems').filter(function (i) { return i.order_id === o.order_id; }).map(itemOut_),
    customer: customerOut_(dbFind('Customers', o.customer_id) || { nama: '-', no_wa: '' }),
    branch: strip_(dbFind('Branches', o.branch_id) || {}),
    kasir: kasir ? kasir.nama : '-'
  };
}

function apiGetOrder(token, p) {
  return orderFull_(requireUser_(token), p.order_id);
}

function apiListOrders(token, p) {
  var u = requireUser_(token);
  p = p || {};
  var branch = branchScope_(u, p.branch_id);
  var q = String(p.q || '').trim().toLowerCase();
  var custs = {}, branches = {};
  dbAll('Customers').forEach(function (c) { custs[c.customer_id] = c; });
  dbAll('Branches').forEach(function (b) { branches[b.branch_id] = b; });
  var out = [];
  var rows = dbAll('Orders');
  for (var i = rows.length - 1; i >= 0 && out.length < 100; i--) {
    var o = rows[i];
    if (branch && o.branch_id !== branch) continue;
    if (p.status && o.status !== p.status) continue;
    var c = custs[o.customer_id] || { nama: '-', no_wa: '' };
    if (q && String(o.no_nota).toLowerCase().indexOf(q) < 0 && String(c.nama).toLowerCase().indexOf(q) < 0 &&
      String(c.no_wa).indexOf(q.replace(/\D/g, '') || '#') < 0) continue;
    var x = orderOut_(o);
    x.customer_nama = c.nama;
    x.customer_wa = String(c.no_wa);
    x.branch_nama = (branches[o.branch_id] || {}).nama || '-';
    out.push(x);
  }
  return out;
}

function markPaid_(orderId, metode, when) {
  if (METODE.indexOf(metode) < 0) throw new Error('Pilih metode bayar');
  return dbUpdate('Orders', orderId, { status_bayar: STATUS_BAYAR.LUNAS, metode_bayar: metode, tgl_bayar: when.toISOString() });
}

function apiUpdateStatus(token, p) {
  var u = requireUser_(token);
  return withLock(function () {
    var o = dbFind('Orders', p.order_id);
    if (!o) throw new Error('Order tidak ditemukan');
    assertBranch_(u, o.branch_id);
    var now = new Date();
    var bayar = o.status_bayar;
    if (p.to_status === 'DIAMBIL' && bayar !== STATUS_BAYAR.LUNAS && p.payment) {
      if (METODE.indexOf(p.payment.metode_bayar) < 0) throw new Error('Pilih metode bayar');
      bayar = STATUS_BAYAR.LUNAS;
    }
    var chk = canTransition(o.status, p.to_status, bayar);
    if (!chk.ok) throw new Error(chk.reason);
    if (bayar !== o.status_bayar) markPaid_(o.order_id, p.payment.metode_bayar, now);
    var patch = { status: p.to_status };
    if (p.to_status === 'SELESAI') patch.tgl_selesai = now.toISOString();
    if (p.to_status === 'DIAMBIL') patch.tgl_diambil = now.toISOString();
    var saved = dbUpdate('Orders', o.order_id, patch);
    logStatus_(o.order_id, p.to_status, u.user_id, now);
    return { order: orderOut_(saved) };
  });
}

function apiPayOrder(token, p) {
  var u = requireUser_(token);
  return withLock(function () {
    var o = dbFind('Orders', p.order_id);
    if (!o) throw new Error('Order tidak ditemukan');
    assertBranch_(u, o.branch_id);
    if (o.status_bayar === STATUS_BAYAR.LUNAS) throw new Error('Order sudah lunas');
    return orderOut_(markPaid_(o.order_id, p.metode_bayar, new Date()));
  });
}

/** Hapus order beserta barang & riwayat statusnya (OWNER). */
function apiDeleteOrder(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    var o = dbFind('Orders', p.order_id);
    if (!o) throw new Error('Order tidak ditemukan');
    dbDeleteWhere('OrderItems', function (i) { return i.order_id === o.order_id; });
    dbDeleteWhere('StatusLog', function (l) { return l.order_id === o.order_id; });
    dbDelete('Orders', o.order_id);
    return true;
  });
}

/**
 * Edit isi order (OWNER): pelanggan, layanan, barang, catatan.
 * No nota, status, dan pembayaran tetap. Harga & diskon lama dipertahankan
 * untuk barang/pelanggan yang tidak berubah, agar order lama tidak ikut harga baru.
 */
function apiEditOrder(token, p) {
  requireUser_(token, [ROLES.OWNER]);
  return withLock(function () {
    var o = dbFind('Orders', p.order_id);
    if (!o) throw new Error('Order tidak ditemukan');
    var cust = dbFind('Customers', p.customer_id);
    if (!cust) throw new Error('Pelanggan tidak ditemukan');
    if (LAYANAN.indexOf(p.layanan) < 0) throw new Error('Layanan tidak valid');
    if (!p.lines || !p.lines.length) throw new Error('Minimal satu barang');
    var old = {};
    dbAll('OrderItems').forEach(function (i) { if (i.order_id === o.order_id && !old[i.item_id]) old[i.item_id] = i; });
    var sameLayanan = p.layanan === o.layanan;
    var masters = [];
    var lines = p.lines.map(function (l) {
      var it = dbFind('Items', l.item_id);
      var prev = old[l.item_id];
      if (!prev && (!it || !isTrue_(it.aktif))) throw new Error('Barang tidak ditemukan');
      var base = it ? strip_(it) : { item_id: prev.item_id, nama: prev.nama_item, satuan: prev.satuan };
      if (prev) {
        base.nama = prev.nama_item;
        base.satuan = prev.satuan;
        if (sameLayanan || !it) base.harga_standar = base.harga_express = prev.harga_satuan;
      }
      if (it) masters.push(it);
      return calcLine(base, l, p.layanan);
    });
    var persen = p.customer_id === o.customer_id ? Number(o.diskon_persen) || 0
      : (isTrue_(cust.is_member) ? Number(getSettings().diskon_member_persen) || 0 : 0);
    var tot = calcOrder(lines, persen > 0, persen);
    var saved = dbUpdate('Orders', o.order_id, {
      customer_id: cust.customer_id, layanan: p.layanan,
      estimasi_selesai: masters.length ? estimateDone(o.tgl_masuk, masters, p.layanan).toISOString() : o.estimasi_selesai,
      subtotal: tot.subtotal, diskon_persen: tot.diskon_persen, diskon_rp: tot.diskon_rp, total: tot.total,
      catatan: String(p.catatan || '').slice(0, 500)
    });
    dbDeleteWhere('OrderItems', function (i) { return i.order_id === o.order_id; });
    dbInsertMany('OrderItems', lines.map(function (l) { return Object.assign({ order_id: o.order_id }, l); }));
    return { order: orderOut_(saved) };
  });
}
