const test = require('node:test');
const assert = require('node:assert');
const { post, ok, seedBasic } = require('./gas-harness.js');

function setupOrderCtx() {
  const s = seedBasic();
  s.cust = ok(post(s.ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, s.k1));
  s.member = ok(post(s.ctx, 'saveCustomer', { nama: 'Mira', no_wa: '08129999999', is_member: true }, s.token));
  return s;
}

test('kasir order forced to own branch, sequential nota, totals', () => {
  const { ctx, k1, b1, b2, cust, kg, meter, pcs } = setupOrderCtx();
  const r = ok(post(ctx, 'createOrder', { branch_id: b2.branch_id, customer_id: cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: kg.item_id, qty: '2,5' }, { item_id: meter.item_id, panjang: 2, lebar: '1,5' }, { item_id: pcs.item_id, qty: 1 }],
    bayar_sekarang: false }, k1));
  assert.strictEqual(r.order.branch_id, b1.branch_id);
  assert.match(r.order.no_nota, /^CB1-\d{8}-001$/);
  assert.strictEqual(r.order.total, 17500 + 45000 + 20000);
  assert.strictEqual(r.order.status, 'DITERIMA');
  assert.strictEqual(r.order.status_bayar, 'BELUM');
  assert.strictEqual(r.items.length, 3);
  const r2 = ok(post(ctx, 'createOrder', { customer_id: cust.customer_id, layanan: 'EXPRESS', lines: [{ item_id: kg.item_id, qty: 1 }],
    bayar_sekarang: true, metode_bayar: 'TUNAI' }, k1));
  assert.match(r2.order.no_nota, /-002$/);
  assert.strictEqual(r2.order.total, 10000);
  assert.strictEqual(r2.order.status_bayar, 'LUNAS');
  assert.ok(r2.order.tgl_bayar);
  assert.strictEqual(ctx.dbAll('StatusLog').length, 2);
});

test('member discount applied', () => {
  const { ctx, k1, member, pcs } = setupOrderCtx();
  const r = ok(post(ctx, 'createOrder', { customer_id: member.customer_id, layanan: 'STANDAR', lines: [{ item_id: pcs.item_id, qty: 5 }], bayar_sekarang: false }, k1));
  assert.deepStrictEqual([r.order.subtotal, r.order.diskon_persen, r.order.diskon_rp, r.order.total], [100000, 10, 10000, 90000]);
});

test('invalid orders write nothing', () => {
  const { ctx, k1, cust, kg } = setupOrderCtx();
  const base = { customer_id: cust.customer_id, layanan: 'STANDAR', lines: [{ item_id: kg.item_id, qty: 1 }], bayar_sekarang: false };
  assert.match(post(ctx, 'createOrder', { ...base, lines: [{ item_id: kg.item_id, qty: '0' }] }, k1).error, /Jumlah harus lebih dari 0/);
  assert.match(post(ctx, 'createOrder', { ...base, lines: [] }, k1).error, /Minimal satu barang/);
  assert.match(post(ctx, 'createOrder', { ...base, bayar_sekarang: true }, k1).error, /Pilih metode bayar/);
  assert.match(post(ctx, 'createOrder', { ...base, customer_id: 'x' }, k1).error, /Pelanggan tidak ditemukan/);
  assert.match(post(ctx, 'createOrder', { ...base, lines: [{ item_id: 'x', qty: 1 }] }, k1).error, /Barang tidak ditemukan/);
  assert.strictEqual(ctx.dbAll('Orders').length, 0);
  assert.strictEqual(ctx.dbAll('OrderItems').length, 0);
});

test('owner chooses branch; price snapshot survives price change', () => {
  const { ctx, token, k1, b2, cust, kg } = setupOrderCtx();
  const r = ok(post(ctx, 'createOrder', { branch_id: b2.branch_id, customer_id: cust.customer_id, layanan: 'STANDAR', lines: [{ item_id: kg.item_id, qty: 1 }], bayar_sekarang: false }, token));
  assert.match(r.order.no_nota, /^CB2-/);
  ok(post(ctx, 'saveItem', { ...kg, harga_standar: 9999 }, token));
  const g = ok(post(ctx, 'getOrder', { order_id: r.order.order_id }, token));
  assert.strictEqual(g.items[0].harga_satuan, 7000);
  assert.strictEqual(g.customer.nama, 'Budi');
  assert.strictEqual(post(ctx, 'getOrder', { order_id: r.order.order_id }, k1).error, 'Akses ditolak');
});

test('receipt html, pdf (cached) and WA link', () => {
  const { ctx, k1, cust, kg } = setupOrderCtx();
  const r = ok(post(ctx, 'createOrder', { customer_id: cust.customer_id, layanan: 'STANDAR', lines: [{ item_id: kg.item_id, qty: 1 }], bayar_sekarang: false }, k1));
  const id = r.order.order_id;
  assert.ok(ok(post(ctx, 'receiptHtml', { order_id: id }, k1)).includes(r.order.no_nota));
  const url = ok(post(ctx, 'createPdf', { order_id: id }, k1));
  assert.match(url, /^https:\/\//);
  assert.strictEqual(ok(post(ctx, 'createPdf', { order_id: id }, k1)), url);
  assert.strictEqual(ctx.__files.length, 1);
  const wa = ok(post(ctx, 'waLink', { order_id: id, event: 'DITERIMA' }, k1));
  assert.ok(wa.startsWith('https://wa.me/628123456789?text='));
  assert.ok(decodeURIComponent(wa).includes(url));
  assert.match(post(ctx, 'waLink', { order_id: id, event: 'X' }, k1).error, /Event tidak dikenal/);
});
