const test = require('node:test');
const assert = require('node:assert');
const { buildWaMessage, waLink } = require('../api/Notify.js');

const ctx = { nama_usaha: 'Laundry Kami', cabang: 'Cabang 1', no_nota: 'CB1-20261215-001', nama: 'Budi',
  total: 90000, status_bayar: 'BELUM', estimasi_selesai: '2026-12-18', pdf_url: 'https://drive.google.com/x' };

test('messages for each event contain key info', () => {
  for (const ev of ['DITERIMA', 'PROSES', 'SELESAI', 'DIAMBIL']) {
    const m = buildWaMessage(ev, ctx);
    assert.match(m, /CB1-20261215-001/);
    assert.match(m, /Budi/);
  }
  const s = buildWaMessage('SELESAI', ctx);
  assert.match(s, /Rp 90\.000/);
  assert.match(s, /https:\/\/drive\.google\.com\/x/);
  assert.match(buildWaMessage('DITERIMA', ctx), /2026-12-18/);
});

test('reminder mentions days late', () => {
  assert.match(buildWaMessage('PENGINGAT', { ...ctx, hari_terlambat: 9 }), /9 hari/);
});

test('waLink encodes text', () => {
  assert.strictEqual(waLink('628123', 'a b&c'), 'https://wa.me/628123?text=a%20b%26c');
});
