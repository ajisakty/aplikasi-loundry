const test = require('node:test');
const assert = require('node:assert');
const { summarize } = require('../api/Aggregate.js');

const now = new Date('2026-12-15T05:00:00Z'); // 12:00 WIB
const orders = [
  { status: 'DIAMBIL', status_bayar: 'LUNAS', total: 50000, tgl_masuk: '2026-12-15T01:00:00Z', tgl_bayar: '2026-12-15T02:00:00Z' },
  { status: 'SELESAI', status_bayar: 'LUNAS', total: 30000, tgl_masuk: '2026-12-14T01:00:00Z', tgl_bayar: '2026-12-14T02:00:00Z', tgl_selesai: '2026-12-14T03:00:00Z' },
  { status: 'PROSES', status_bayar: 'BELUM', total: 20000, tgl_masuk: '2026-12-15T03:00:00Z', tgl_bayar: '' },
  { status: 'SELESAI', status_bayar: 'BELUM', total: 15000, tgl_masuk: '2026-12-01T01:00:00Z', tgl_bayar: '', tgl_selesai: '2026-12-07T03:00:00Z' },
  { status: 'DIAMBIL', status_bayar: 'LUNAS', total: 99000, tgl_masuk: '2026-11-20T01:00:00Z', tgl_bayar: '2026-11-20T01:00:00Z' }
];

test('summarize omzet, status, unpaid, overdue, daily', () => {
  const r = summarize(orders, { from: '2026-12-13', to: '2026-12-15', now, batasHari: 7 });
  assert.strictEqual(r.omzet_hari_ini, 50000);
  assert.strictEqual(r.omzet_periode, 80000);
  assert.strictEqual(r.jumlah_order, 3);
  assert.deepStrictEqual(r.per_status, { DITERIMA: 0, PROSES: 1, SELESAI: 1, DIAMBIL: 1 });
  assert.deepStrictEqual(r.belum_lunas, { jumlah: 2, nominal: 35000 });
  assert.strictEqual(r.terlambat, 1);
  assert.deepStrictEqual(r.harian, [
    { tanggal: '2026-12-13', omzet: 0 }, { tanggal: '2026-12-14', omzet: 30000 }, { tanggal: '2026-12-15', omzet: 50000 }
  ]);
});

test('summarize rejects bad range', () => {
  assert.throws(() => summarize([], { from: '2026-12-15', to: '2026-12-01', now, batasHari: 7 }), /Rentang tanggal/);
  assert.throws(() => summarize([], { from: '2026-01-01', to: '2026-12-31', now, batasHari: 7 }), /maksimal 92 hari/);
});
