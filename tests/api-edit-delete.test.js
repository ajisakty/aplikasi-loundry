const test = require('node:test');
const assert = require('node:assert');
const { post, ok, seedBasic } = require('./gas-harness.js');

function setup() {
  const s = seedBasic();
  s.cust = ok(post(s.ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, s.k1));
  s.member = ok(post(s.ctx, 'saveCustomer', { nama: 'Mira', no_wa: '08129999999', is_member: true }, s.token));
  s.order = ok(post(s.ctx, 'createOrder', { customer_id: s.cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.kg.item_id, qty: 2 }, { item_id: s.pcs.item_id, qty: 1 }], bayar_sekarang: false }, s.k1)).order;
  return s;
}

test('owner deletes order with its items and status log; others untouched', () => {
  const s = setup();
  const keep = ok(post(s.ctx, 'createOrder', { customer_id: s.cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.kg.item_id, qty: 1 }], bayar_sekarang: false }, s.k1)).order;
  ok(post(s.ctx, 'deleteOrder', { order_id: s.order.order_id }, s.token));
  assert.strictEqual(s.ctx.dbAll('Orders').map(o => o.order_id).join(), keep.order_id);
  assert.ok(s.ctx.dbAll('OrderItems').every(i => i.order_id === keep.order_id));
  assert.strictEqual(s.ctx.dbAll('OrderItems').length, 1);
  assert.strictEqual(s.ctx.dbAll('StatusLog').length, 1);
  assert.strictEqual(ok(post(s.ctx, 'getOrder', { order_id: keep.order_id }, s.token)).items.length, 1);
});

test('kasir cannot edit or delete orders', () => {
  const s = setup();
  assert.strictEqual(post(s.ctx, 'deleteOrder', { order_id: s.order.order_id }, s.k1).error, 'Akses ditolak');
  assert.strictEqual(post(s.ctx, 'editOrder', { order_id: s.order.order_id }, s.k1).error, 'Akses ditolak');
  assert.strictEqual(s.ctx.dbAll('Orders').length, 1);
});

test('edit order recalculates totals, keeps nota/status/old price', () => {
  const s = setup();
  // Harga master naik; baris lama tetap pakai harga lama.
  ok(post(s.ctx, 'saveItem', { ...s.kg, harga_standar: 9000 }, s.token));
  const r = ok(post(s.ctx, 'editOrder', { order_id: s.order.order_id, customer_id: s.cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.kg.item_id, qty: 3 }, { item_id: s.meter.item_id, panjang: 2, lebar: 1 }], catatan: 'revisi' }, s.token));
  assert.strictEqual(r.order.no_nota, s.order.no_nota);
  assert.strictEqual(r.order.status, 'DITERIMA');
  assert.strictEqual(r.order.total, 3 * 7000 + 2 * 15000);
  assert.strictEqual(r.order.catatan, 'revisi');
  const d = ok(post(s.ctx, 'getOrder', { order_id: s.order.order_id }, s.token));
  assert.deepStrictEqual(d.items.map(i => i.nama_item).sort(), ['Cuci Setrika', 'Karpet']);
  assert.strictEqual(s.ctx.dbAll('OrderItems').length, 2);
});

test('edit order: change customer to member applies discount; deleted item line kept', () => {
  const s = setup();
  ok(post(s.ctx, 'deleteItem', { item_id: s.pcs.item_id }, s.token));
  const r = ok(post(s.ctx, 'editOrder', { order_id: s.order.order_id, customer_id: s.member.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.pcs.item_id, qty: 2 }] }, s.token));
  assert.deepStrictEqual([r.order.subtotal, r.order.diskon_persen, r.order.total], [40000, 10, 36000]);
  assert.match(post(s.ctx, 'editOrder', { order_id: s.order.order_id, customer_id: s.member.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: 'nope', qty: 1 }] }, s.token).error, /Barang tidak ditemukan/);
  assert.match(post(s.ctx, 'editOrder', { order_id: s.order.order_id, customer_id: s.member.customer_id, layanan: 'STANDAR',
    lines: [] }, s.token).error, /Minimal satu/);
});

test('master delete: refuses when in use, deletes otherwise', () => {
  const s = setup();
  const cat = s.ctx.dbAll('Categories')[0];
  assert.match(post(s.ctx, 'deleteCategory', { category_id: cat.category_id }, s.token).error, /masih dipakai 3 barang/);
  assert.match(post(s.ctx, 'deleteBranch', { branch_id: s.b1.branch_id }, s.token).error, /masih dipakai 1 order/);
  assert.match(post(s.ctx, 'deleteBranch', { branch_id: s.b2.branch_id }, s.token).error, /masih dipakai 1 user/);
  const kasir1 = s.ctx.dbAll('Users').find(u => u.username === 'kasir1');
  assert.match(post(s.ctx, 'deleteUser', { user_id: kasir1.user_id }, s.token).error, /masih dipakai 1 order/);
  assert.match(post(s.ctx, 'deleteUser', { user_id: s.user.user_id }, s.token).error, /akun sendiri/);
  assert.match(post(s.ctx, 'deleteCustomer', { customer_id: s.cust.customer_id }, s.token).error, /punya 1 order/);

  const kasir2 = s.ctx.dbAll('Users').find(u => u.username === 'kasir2');
  ok(post(s.ctx, 'deleteUser', { user_id: kasir2.user_id }, s.token));
  ok(post(s.ctx, 'deleteBranch', { branch_id: s.b2.branch_id }, s.token));
  ok(post(s.ctx, 'deleteCustomer', { customer_id: s.member.customer_id }, s.token));
  const dupCat = ok(post(s.ctx, 'saveCategory', { nama: 'Dobel' }, s.token));
  ok(post(s.ctx, 'deleteCategory', { category_id: dupCat.category_id }, s.token));
  assert.strictEqual(s.ctx.dbAll('Branches').length, 1);
  assert.strictEqual(s.ctx.dbAll('Categories').length, 1);
  assert.strictEqual(s.ctx.dbAll('Customers').length, 1);
  assert.ok(!s.ctx.dbAll('Users').some(u => u.username === 'kasir2'));
});

test('kasir cannot delete master data or customers', () => {
  const s = setup();
  for (const a of ['deleteBranch', 'deleteUser', 'deleteCategory', 'deleteItem', 'deleteCustomer']) {
    assert.strictEqual(post(s.ctx, a, { item_id: s.kg.item_id, customer_id: s.cust.customer_id }, s.k1).error, 'Akses ditolak', a);
  }
});
