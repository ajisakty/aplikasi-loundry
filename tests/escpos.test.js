const test = require('node:test');
const assert = require('node:assert');
const { receiptEscpos, receiptText, rawbtUrl } = require('../web/js/escpos.js');

const data = {
  settings: { nama_usaha: 'Bersih Jaya', footer_nota: 'Terima kasih' },
  branch: { nama: 'Cabang 1', alamat: 'Jl. A', telp: '0811', lebar_struk: 58 },
  kasir: 'Kasir Satu',
  customer: { nama: 'Budi Ságara', no_wa: '628123' },
  order: { no_nota: 'CB1-20261215-001', tgl_masuk: '2026-12-15T03:00:00.000Z', estimasi_selesai: '2026-12-18T03:00:00.000Z',
    layanan: 'EXPRESS', subtotal: 100000, diskon_persen: 10, diskon_rp: 10000, total: 90000, status_bayar: 'LUNAS', metode_bayar: 'QRIS' },
  items: [
    { nama_item: 'Cuci Setrika', satuan: 'KG', qty: 2.5, panjang: '', lebar: '', harga_satuan: 10000, subtotal: 25000 },
    { nama_item: 'Karpet', satuan: 'METER', qty: 3, panjang: 2, lebar: 1.5, harga_satuan: 25000, subtotal: 75000 }
  ]
};

const textLines = out => out.replace(/\x1b[@]|\x1b[aE].|\x1d!.|\x1dVA./g, '').split('\n');

test('escpos receipt has key info, ascii only, starts with init and ends with cut', () => {
  const out = receiptEscpos(data);
  assert.ok(out.startsWith('\x1b@'));
  assert.ok(out.endsWith('\x1dVA\x03'));
  for (const s of ['BERSIH JAYA', 'CB1-20261215-001', 'Kasir Satu', 'Budi Sagara', '2,5 kg x 10.000', '2x1,5m=3m2 x 25.000',
    '100.000', '-10.000', '90.000', 'LUNAS (QRIS)', 'EXPRESS', '18/12/2026', 'Terima kasih', '15/12/2026 10:00']) {
    assert.ok(out.includes(s), 'missing ' + s);
  }
  assert.ok(/^[\x00-\x7f]*$/.test(out), 'non-ascii byte');
});

test('lines fit printer width (32 cols at 58mm, 48 at 80mm)', () => {
  const long = { ...data, customer: { nama: 'Nama Pelanggan Yang Sangat Panjang Sekali Sampai Lewat Batas' } };
  for (const t of textLines(receiptEscpos(long))) assert.ok(t.length <= 32, 'too wide: ' + t);
  const wide = receiptEscpos({ ...long, branch: { ...data.branch, lebar_struk: 80 } });
  const lines = textLines(wide);
  for (const t of lines) assert.ok(t.length <= 48, 'too wide: ' + t);
  assert.ok(lines.some(t => t.length === 48));
});

test('unpaid receipt without discount', () => {
  const out = receiptEscpos({ ...data, order: { ...data.order, status_bayar: 'BELUM', metode_bayar: '', diskon_rp: 0 } });
  assert.ok(out.includes('BELUM LUNAS'));
  assert.ok(!out.includes('Diskon'));
});

test('rawbtUrl is an Android intent for RawBT with base64 payload', () => {
  const url = rawbtUrl(data);
  const m = url.match(/^intent:base64,([A-Za-z0-9+/=]+)#Intent;scheme=rawbt;package=ru\.a402d\.rawbtprinter;end;$/);
  assert.ok(m);
  assert.strictEqual(Buffer.from(m[1], 'base64').toString('latin1'), receiptEscpos(data));
});

test('receiptText: same receipt as plain 32-col text (centered header, no printer codes)', () => {
  const t = receiptText({ ...data, branch: { ...data.branch, lebar_struk: 80 } });
  assert.ok(!/[\x00-\x09\x0b-\x1f]/.test(t), 'control code');
  const lines = t.split('\n');
  assert.ok(lines.every(l => l.length <= 32));
  assert.strictEqual(lines[0], '          BERSIH JAYA');
  for (const s of ['CB1-20261215-001', '2,5 kg x 10.000', '90.000', 'LUNAS (QRIS)', 'Terima kasih']) assert.ok(t.includes(s), 'missing ' + s);
  assert.ok(!t.endsWith('\n'));
});
