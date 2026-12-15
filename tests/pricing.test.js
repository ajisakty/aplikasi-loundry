const test = require('node:test');
const assert = require('node:assert');
const { calcLine, calcOrder, estimateDone } = require('../api/Pricing.js');

const kg = { item_id: 'I1', nama: 'Cuci Setrika', satuan: 'KG', harga_standar: 7000, harga_express: 10000, est_hari_standar: 3, est_hari_express: 1 };
const meter = { item_id: 'I2', nama: 'Karpet', satuan: 'METER', harga_standar: 15000, harga_express: 20000, est_hari_standar: 2, est_hari_express: 1 };
const pcs = { item_id: 'I3', nama: 'Bed Cover', satuan: 'PCS', harga_standar: 20000, harga_express: 30000, est_hari_standar: 2, est_hari_express: 1 };

test('KG line standard and express', () => {
  const l = calcLine(kg, { qty: '2,5' }, 'STANDAR');
  assert.strictEqual(l.subtotal, 17500);
  assert.strictEqual(l.qty, 2.5);
  assert.strictEqual(l.nama_item, 'Cuci Setrika');
  assert.strictEqual(l.harga_satuan, 7000);
  assert.strictEqual(calcLine(kg, { qty: '2,5' }, 'EXPRESS').subtotal, 25000);
});

test('METER line uses panjang x lebar', () => {
  const l = calcLine(meter, { panjang: 2, lebar: '1,5' }, 'STANDAR');
  assert.strictEqual(l.qty, 3);
  assert.strictEqual(l.subtotal, 45000);
  assert.strictEqual(l.panjang, 2);
  assert.strictEqual(l.lebar, 1.5);
});

test('PCS line', () => {
  assert.strictEqual(calcLine(pcs, { qty: 3 }, 'STANDAR').subtotal, 60000);
});

test('invalid quantities throw', () => {
  for (const q of ['0', '', -1, 'abc']) {
    assert.throws(() => calcLine(kg, { qty: q }, 'STANDAR'), /Jumlah harus lebih dari 0/);
  }
  assert.throws(() => calcLine(meter, { panjang: 2, lebar: '' }, 'STANDAR'), /Jumlah harus lebih dari 0/);
  assert.throws(() => calcLine(kg, { qty: 1 }, 'KILAT'), /Layanan tidak valid/);
});

test('calcOrder member discount', () => {
  assert.deepStrictEqual(calcOrder([{ subtotal: 60000 }, { subtotal: 40000 }], true, 10),
    { subtotal: 100000, diskon_persen: 10, diskon_rp: 10000, total: 90000 });
  assert.deepStrictEqual(calcOrder([{ subtotal: 100000 }], false, 10),
    { subtotal: 100000, diskon_persen: 0, diskon_rp: 0, total: 100000 });
});

test('estimateDone uses max days of layanan', () => {
  const d = estimateDone(new Date('2026-12-15T03:00:00Z'), [kg, meter], 'STANDAR');
  assert.strictEqual(d.toISOString(), '2026-12-18T03:00:00.000Z');
  const e = estimateDone(new Date('2026-12-15T03:00:00Z'), [kg, meter], 'EXPRESS');
  assert.strictEqual(e.toISOString(), '2026-12-16T03:00:00.000Z');
});
