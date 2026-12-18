const test = require('node:test');
const assert = require('node:assert');
const { post, ok, seedBasic } = require('./gas-harness.js');

function setup() {
  const s = seedBasic();
  const c1 = ok(post(s.ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, s.k1));
  const c2 = ok(post(s.ctx, 'saveCustomer', { nama: 'Sari', no_wa: '08130000000' }, s.k2));
  const mk = (tk, c) => ok(post(s.ctx, 'createOrder', { customer_id: c.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.pcs.item_id, qty: 1 }], bayar_sekarang: true, metode_bayar: 'TUNAI' }, tk)).order;
  s.o1 = mk(s.k1, c1); s.o2 = mk(s.k2, c2);
  for (const st of ['PROSES', 'SELESAI']) {
    ok(post(s.ctx, 'updateStatus', { order_id: s.o1.order_id, to_status: st }, s.k1));
    ok(post(s.ctx, 'updateStatus', { order_id: s.o2.order_id, to_status: st }, s.k2));
  }
  // o1 selesai 9 hari lalu
  s.ctx.dbUpdate('Orders', s.o1.order_id, { tgl_selesai: new Date(Date.now() - 9 * 86400000).toISOString() });
  return s;
}

test('overdue list scoped by branch', () => {
  const s = setup();
  const own = ok(post(s.ctx, 'overdue', {}, s.token));
  assert.strictEqual(own.length, 1);
  assert.strictEqual(own[0].hari_terlambat, 9);
  assert.strictEqual(own[0].order.customer_nama, 'Budi');
  assert.strictEqual(ok(post(s.ctx, 'overdue', { branch_id: s.b1.branch_id }, s.k2)).length, 0);
  assert.strictEqual(ok(post(s.ctx, 'overdue', {}, s.k1)).length, 1);
});

test('dashboard scoped by branch', () => {
  const s = setup();
  const all = ok(post(s.ctx, 'dashboard', {}, s.token));
  assert.strictEqual(all.omzet_hari_ini, 40000);
  assert.strictEqual(all.terlambat, 1);
  const k2 = ok(post(s.ctx, 'dashboard', { branch_id: s.b1.branch_id }, s.k2));
  assert.strictEqual(k2.omzet_hari_ini, 20000);
  assert.strictEqual(k2.terlambat, 0);
  const b1 = ok(post(s.ctx, 'dashboard', { branch_id: s.b1.branch_id }, s.token));
  assert.strictEqual(b1.omzet_hari_ini, 20000);
  assert.ok(Array.isArray(all.harian) && all.harian.length >= 1);
});

test('dashboard bulanan: this month income, unpaid and new customers, scoped by branch', () => {
  const s = setup();
  const c3 = ok(post(s.ctx, 'saveCustomer', { nama: 'Tono', no_wa: '08140000000' }, s.k1));
  ok(post(s.ctx, 'createOrder', { customer_id: c3.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.pcs.item_id, qty: 1 }], bayar_sekarang: false }, s.k1));
  const all = ok(post(s.ctx, 'dashboard', {}, s.token)).bulanan;
  assert.strictEqual(all.bulan.length, 13);
  const cur = all.bulan[12];
  assert.strictEqual(cur.income, 40000);
  assert.deepStrictEqual(cur.belum, { jumlah: 1, nominal: 20000 });
  assert.strictEqual(cur.pelanggan_baru, 3);
  assert.deepStrictEqual(all.semua, { income: cur.income, belum: cur.belum, pelanggan_baru: cur.pelanggan_baru });
  // Kasir cabang 2 hanya melihat cabangnya, walau meminta cabang lain.
  const k2 = ok(post(s.ctx, 'dashboard', { branch_id: s.b1.branch_id }, s.k2)).bulanan.bulan[12];
  assert.deepStrictEqual(k2, { bulan: cur.bulan, income: 20000, belum: { jumlah: 0, nominal: 0 }, pelanggan_baru: 1 });
});
