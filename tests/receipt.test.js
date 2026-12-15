const test = require('node:test');
const assert = require('node:assert');
const { renderReceipt } = require('../api/Receipt.js');

const data = {
  settings: { nama_usaha: 'Bersih Jaya', footer_nota: 'Terima kasih' },
  branch: { nama: 'Cabang 1', alamat: 'Jl. A', telp: '0811', lebar_struk: 58 },
  kasir: 'Kasir Satu',
  customer: { nama: 'Budi <b>', no_wa: '628123' },
  order: { no_nota: 'CB1-20261215-001', tgl_masuk: '2026-12-15T03:00:00.000Z', estimasi_selesai: '2026-12-18T03:00:00.000Z',
    layanan: 'EXPRESS', subtotal: 100000, diskon_persen: 10, diskon_rp: 10000, total: 90000, status_bayar: 'LUNAS', metode_bayar: 'QRIS' },
  items: [
    { nama_item: 'Cuci Setrika', satuan: 'KG', qty: 2.5, panjang: '', lebar: '', harga_satuan: 10000, subtotal: 25000 },
    { nama_item: 'Karpet', satuan: 'METER', qty: 3, panjang: 2, lebar: 1.5, harga_satuan: 25000, subtotal: 75000 }
  ]
};

test('receipt contains key info and escapes html', () => {
  const html = renderReceipt(data);
  for (const s of ['BERSIH JAYA', 'CB1-20261215-001', 'Kasir Satu', 'Cuci Setrika', '2,5 kg x 10.000', '2 x 1,5 m = 3 m²',
    '100.000', '-10.000', '90.000', 'LUNAS', 'QRIS', 'EXPRESS', '18/12/2026', 'Terima kasih', '15/12/2026 10:00']) {
    assert.ok(html.includes(s), 'missing ' + s);
  }
  assert.ok(html.includes('Budi &lt;b&gt;'));
  assert.ok(!html.includes('Budi <b>'));
  assert.match(html, /58mm/);
});

test('receipt width 80 and unpaid', () => {
  const html = renderReceipt({ ...data, branch: { ...data.branch, lebar_struk: 80 }, order: { ...data.order, status_bayar: 'BELUM', metode_bayar: '', diskon_rp: 0, diskon_persen: 0 } });
  assert.match(html, /80mm/);
  assert.ok(html.includes('BELUM LUNAS'));
  assert.ok(!html.includes('Diskon'));
});
