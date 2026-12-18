const test = require('node:test');
const assert = require('node:assert');
const { buildWaMessage, waUrl, waOrderUrl } = require('../web/js/wa.js');

const ctx = { nama_usaha: 'Laundry Kami', cabang: 'Cabang 1', no_nota: 'CB1-20261215-001', nama: 'Budi',
  total: 90000, status_bayar: 'BELUM', estimasi_selesai: '2026-12-18T03:00:00.000Z', struk: 'STRUK\nNo  CB1-20261215-001' };

test('messages for each event contain key info, no links', () => {
  for (const ev of ['DITERIMA', 'PROSES', 'SELESAI', 'DIAMBIL']) {
    const m = buildWaMessage(ev, ctx);
    assert.match(m, /CB1-20261215-001/);
    assert.match(m, /Budi/);
    assert.ok(!/https?:\/\//.test(m), 'link in ' + ev);
  }
  assert.match(buildWaMessage('DITERIMA', ctx), /Estimasi selesai: 18\/12\/2026/);
});

test('DITERIMA/SELESAI/DIAMBIL carry the receipt in a monospace block; PROSES does not', () => {
  for (const ev of ['DITERIMA', 'SELESAI', 'DIAMBIL']) assert.ok(buildWaMessage(ev, ctx).endsWith('```\nSTRUK\nNo  CB1-20261215-001\n```'));
  assert.ok(!buildWaMessage('PROSES', ctx).includes('```'));
  assert.match(buildWaMessage('SELESAI', { ...ctx, struk: '' }), /Total: Rp 90\.000 \(Belum lunas\)/);
});

test('reminder mentions days late and total', () => {
  const m = buildWaMessage('PENGINGAT', { ...ctx, hari_terlambat: 9 });
  assert.match(m, /9 hari/);
  assert.match(m, /Rp 90\.000/);
  assert.throws(() => buildWaMessage('X', ctx), /Event tidak dikenal/);
});

test('waUrl encodes text; waOrderUrl builds receipt for the customer number', () => {
  assert.strictEqual(waUrl('628123', 'a b&c'), 'https://wa.me/628123?text=a%20b%26c');
  const url = waOrderUrl({
    order: { no_nota: 'CB1-1', tgl_masuk: '2026-12-15T03:00:00Z', estimasi_selesai: '2026-12-18T03:00:00Z', layanan: 'STANDAR',
      subtotal: 17500, total: 17500, status_bayar: 'LUNAS', metode_bayar: 'TUNAI' },
    items: [{ nama_item: 'Cuci Setrika', satuan: 'KG', qty: 2.5, harga_satuan: 7000, subtotal: 17500 }],
    customer: { nama: 'Budi', no_wa: '628123456789' }, branch: { nama: 'Cabang 1' }, kasir: 'Owner'
  }, 'DITERIMA', { nama_usaha: 'Laundry Kami' });
  assert.ok(url.startsWith('https://wa.me/628123456789?text='));
  const text = decodeURIComponent(url.split('?text=')[1]);
  assert.match(text, /^\*Laundry Kami - Cabang 1\*/);
  assert.match(text, /2,5 kg x 7\.000 +17\.500/);
  assert.match(text, /LUNAS \(TUNAI\)/);
  assert.ok(!/\x1b|\x1d/.test(text), 'no printer codes');
});
