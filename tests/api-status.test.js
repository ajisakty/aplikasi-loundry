const test = require('node:test');
const assert = require('node:assert');
const { post, ok, seedBasic } = require('./gas-harness.js');

function withOrder() {
  const s = seedBasic();
  s.cust = ok(post(s.ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, s.k1));
  s.order = ok(post(s.ctx, 'createOrder', { customer_id: s.cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.kg.item_id, qty: 2 }], bayar_sekarang: false }, s.k1)).order;
  return s;
}
const upd = (s, to, extra, tk) => post(s.ctx, 'updateStatus', { order_id: s.order.order_id, to_status: to, ...extra }, tk || s.k1);

test('status flow with logs and dates', () => {
  const s = withOrder();
  assert.match(upd(s, 'SELESAI').error, /tidak bisa diubah/);
  assert.strictEqual(ok(upd(s, 'PROSES')).order.status, 'PROSES');
  const sel = ok(upd(s, 'SELESAI')).order;
  assert.ok(sel.tgl_selesai);
  assert.strictEqual(upd(s, 'DIAMBIL').error, 'Order belum lunas');
  const amb = ok(upd(s, 'DIAMBIL', { payment: { metode_bayar: 'TUNAI' } })).order;
  assert.strictEqual(amb.status, 'DIAMBIL');
  assert.strictEqual(amb.status_bayar, 'LUNAS');
  assert.strictEqual(amb.metode_bayar, 'TUNAI');
  assert.ok(amb.tgl_diambil && amb.tgl_bayar);
  assert.strictEqual(s.ctx.dbAll('StatusLog').filter(l => l.order_id === s.order.order_id).length, 4);
});

test('invalid payment method on pickup rejected, nothing changes', () => {
  const s = withOrder();
  ok(upd(s, 'PROSES')); ok(upd(s, 'SELESAI'));
  assert.match(upd(s, 'DIAMBIL', { payment: { metode_bayar: 'BON' } }).error, /Pilih metode bayar/);
  const o = ok(post(s.ctx, 'getOrder', { order_id: s.order.order_id }, s.k1)).order;
  assert.strictEqual(o.status, 'SELESAI');
  assert.strictEqual(o.status_bayar, 'BELUM');
});

test('other branch kasir denied; owner allowed', () => {
  const s = withOrder();
  assert.strictEqual(upd(s, 'PROSES', {}, s.k2).error, 'Akses ditolak');
  assert.strictEqual(ok(upd(s, 'PROSES', {}, s.token)).order.status, 'PROSES');
});

test('payOrder', () => {
  const s = withOrder();
  assert.match(post(s.ctx, 'payOrder', { order_id: s.order.order_id, metode_bayar: 'X' }, s.k1).error, /Pilih metode bayar/);
  const o = ok(post(s.ctx, 'payOrder', { order_id: s.order.order_id, metode_bayar: 'QRIS' }, s.k1));
  assert.strictEqual(o.status_bayar, 'LUNAS');
  assert.match(post(s.ctx, 'payOrder', { order_id: s.order.order_id, metode_bayar: 'QRIS' }, s.k1).error, /sudah lunas/);
});

test('listOrders scoped by branch, filter by status and search', () => {
  const s = withOrder();
  const c2 = ok(post(s.ctx, 'saveCustomer', { nama: 'Sari', no_wa: '08130000000' }, s.k2));
  ok(post(s.ctx, 'createOrder', { customer_id: c2.customer_id, layanan: 'STANDAR', lines: [{ item_id: s.pcs.item_id, qty: 1 }], bayar_sekarang: false }, s.k2));
  const k1list = ok(post(s.ctx, 'listOrders', { branch_id: s.b2.branch_id }, s.k1));
  assert.deepStrictEqual(k1list.map(o => o.customer_nama), ['Budi']);
  assert.strictEqual(ok(post(s.ctx, 'listOrders', {}, s.token)).length, 2);
  assert.strictEqual(ok(post(s.ctx, 'listOrders', { branch_id: s.b2.branch_id }, s.token)).length, 1);
  assert.strictEqual(ok(post(s.ctx, 'listOrders', { status: 'PROSES' }, s.token)).length, 0);
  assert.strictEqual(ok(post(s.ctx, 'listOrders', { q: 'sari' }, s.token)).length, 1);
  assert.strictEqual(ok(post(s.ctx, 'listOrders', { q: s.order.no_nota }, s.token)).length, 1);
  const row = ok(post(s.ctx, 'listOrders', {}, s.k1))[0];
  assert.strictEqual(row.branch_nama, 'Cabang 1');
  assert.strictEqual(row.total, 14000);
});
