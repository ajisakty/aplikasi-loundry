const test = require('node:test');
const assert = require('node:assert');
const { invoiceLayout } = require('../web/js/invoice-pdf.js');

const item = (nama, extra) => ({ nama_item: nama, satuan: 'PCS', qty: 1, harga_satuan: 100000, subtotal: 100000, ...extra });
const data = {
  settings: { nama_usaha: 'Juragan Loundry', info_pembayaran: 'Nama : BCA a/n MARYONO\n\nNo Rek : 6580400173  ' },
  branch: { nama: 'Cabang 1', alamat: 'Jl. Merdeka 10', telp: '0811', lebar_struk: 58 },
  kasir: 'Kasir Satu',
  customer: { nama: 'Ketut Susilo', no_wa: '6289512345678' },
  order: { no_nota: 'CB1-20261218-001', tgl_masuk: '2026-12-18T03:00:00.000Z', subtotal: 100000, diskon_persen: 0, diskon_rp: 0,
    total: 100000, status_bayar: 'BELUM', metode_bayar: '' },
  items: [item('Kaos')]
};

test('header, kepada, tanggal (WIB, long Indonesian) and nota', () => {
  const l = invoiceLayout(data);
  assert.strictEqual(l.usaha, 'JURAGAN LOUNDRY');
  assert.deepStrictEqual(l.cabang, ['Cabang 1', 'Jl. Merdeka 10 · Telp 0811']);
  assert.deepStrictEqual(l.kepada, ['Ketut Susilo', '089512345678']);
  assert.strictEqual(l.tanggal, 'Jumat, 18 Desember 2026');
  assert.strictEqual(l.no_nota, 'CB1-20261218-001');
  assert.strictEqual(l.fileName, 'CB1-20261218-001.pdf');
});

test('missing alamat/telp are left out', () => {
  assert.deepStrictEqual(invoiceLayout({ ...data, branch: { nama: 'Cabang 1' } }).cabang, ['Cabang 1']);
  assert.deepStrictEqual(invoiceLayout({ ...data, branch: { nama: 'Cabang 1', telp: '0811' } }).cabang, ['Cabang 1', 'Telp 0811']);
});

test('item rows: minimum 4 (padded with blanks), more items grow the table', () => {
  const one = invoiceLayout(data).rows;
  assert.strictEqual(one.length, 4);
  assert.deepStrictEqual(one[0], { ket: 'KAOS', harga: 'Rp 100.000', jml: '1 pcs', total: 'Rp 100.000' });
  assert.deepStrictEqual(one[3], { ket: '', harga: '', jml: '', total: '' });
  const six = invoiceLayout({ ...data, items: ['A', 'B', 'C', 'D', 'E', 'F'].map(n => item(n)) }).rows;
  assert.strictEqual(six.length, 6);
  assert.ok(six.every(r => r.ket));
});

test('kg and meter items', () => {
  const rows = invoiceLayout({ ...data, items: [
    { nama_item: 'Cuci Setrika', satuan: 'KG', qty: 2.5, harga_satuan: 7000, subtotal: 17500 },
    { nama_item: 'Karpet', satuan: 'METER', qty: 3, panjang: 2, lebar: 1.5, harga_satuan: 25000, subtotal: 75000 }
  ] }).rows;
  assert.deepStrictEqual(rows[0], { ket: 'CUCI SETRIKA', harga: 'Rp 7.000', jml: '2,5 kg', total: 'Rp 17.500' });
  assert.deepStrictEqual(rows[1], { ket: 'KARPET (2 x 1,5 m)', harga: 'Rp 25.000', jml: '3 m²', total: 'Rp 75.000' });
});

test('totals: discount rows only for member discount', () => {
  assert.deepStrictEqual(invoiceLayout(data).totals, [{ label: 'TOTAL :', value: 'Rp 100.000', bold: true }]);
  const t = invoiceLayout({ ...data, order: { ...data.order, subtotal: 880000, diskon_persen: 10, diskon_rp: 88000, total: 792000 } }).totals;
  assert.deepStrictEqual(t.map(x => x.label), ['SUBTOTAL :', 'DISKON MEMBER 10% :', 'TOTAL :']);
  assert.deepStrictEqual(t.map(x => x.value), ['Rp 880.000', '- Rp 88.000', 'Rp 792.000']);
});

test('pembayaran: account info when unpaid, LUNAS status when paid, hidden when empty', () => {
  assert.deepStrictEqual(invoiceLayout(data).pembayaran, ['Nama : BCA a/n MARYONO', 'No Rek : 6580400173']);
  assert.deepStrictEqual(invoiceLayout({ ...data, order: { ...data.order, status_bayar: 'LUNAS', metode_bayar: 'QRIS' } }).pembayaran,
    ['Status : LUNAS (QRIS)']);
  assert.deepStrictEqual(invoiceLayout({ ...data, settings: { nama_usaha: 'X' } }).pembayaran, []);
});
