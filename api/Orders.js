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
