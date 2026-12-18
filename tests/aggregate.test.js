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

const { summarizeMonths } = require('../api/Aggregate.js');

test('summarizeMonths: 13 WIB months up to now, income by pay month, unpaid by entry month, new customers', () => {
  const now = new Date('2027-01-10T05:00:00Z');
  const os = [
    { branch_id: 'B1', status_bayar: 'LUNAS', total: 50000, tgl_masuk: '2026-12-30T01:00:00Z', tgl_bayar: '2026-12-31T17:30:00Z' }, // 00:30 1 Jan 2027 WIB
    { branch_id: 'B1', status_bayar: 'LUNAS', total: 30000, tgl_masuk: '2026-12-31T16:00:00Z', tgl_bayar: '2026-12-31T17:00:00Z' }, // 00:00 1 Jan WIB
    { branch_id: 'B1', status_bayar: 'LUNAS', total: 20000, tgl_masuk: '2026-12-01T01:00:00Z', tgl_bayar: '2026-12-31T16:59:59Z' }, // 23:59:59 31 Des WIB
    { branch_id: 'B2', status_bayar: 'BELUM', total: 15000, tgl_masuk: '2026-12-31T17:30:00Z', tgl_bayar: '' }, // Jan WIB
    { branch_id: 'B1', status_bayar: 'BELUM', total: 10000, tgl_masuk: '2026-12-31T10:00:00Z', tgl_bayar: '' }, // Des WIB
    { branch_id: 'B1', status_bayar: 'LUNAS', total: 99000, tgl_masuk: '2025-01-05T01:00:00Z', tgl_bayar: '2025-01-05T01:00:00Z' }, // > 13 bln
    { branch_id: 'B1', status_bayar: 'BELUM', total: 7000, tgl_masuk: '2025-02-01T01:00:00Z', tgl_bayar: '' }
  ];
  const cs = [
    { created_branch_id: 'B1', created_at: '2027-01-02T01:00:00Z' },
    { created_branch_id: 'B2', created_at: '2027-01-03T01:00:00Z' },
    { created_branch_id: 'B1', created_at: '2026-12-31T17:30:00Z' }, // 1 Jan WIB
    { created_branch_id: 'B1', created_at: '2026-11-15T01:00:00Z' },
    { created_branch_id: 'B1', created_at: '' }
  ];
  const r = summarizeMonths(os, cs, { now });
  assert.strictEqual(r.bulan.length, 13);
  assert.strictEqual(r.bulan[0].bulan, '2026-01');
  assert.strictEqual(r.bulan[12].bulan, '2027-01');
  assert.deepStrictEqual(r.bulan.map(m => m.bulan).slice(10), ['2026-11', '2026-12', '2027-01']);
  assert.deepStrictEqual(r.bulan[12], { bulan: '2027-01', income: 80000, belum: { jumlah: 1, nominal: 15000 }, pelanggan_baru: 3 });
  assert.deepStrictEqual(r.bulan[11], { bulan: '2026-12', income: 20000, belum: { jumlah: 1, nominal: 10000 }, pelanggan_baru: 0 });
  assert.strictEqual(r.bulan[10].pelanggan_baru, 1);
  assert.deepStrictEqual(r.semua, { income: 199000, belum: { jumlah: 3, nominal: 32000 }, pelanggan_baru: 4 });

  const b2 = summarizeMonths(os.filter(o => o.branch_id === 'B2'), cs, { now, branchId: 'B2' });
  assert.deepStrictEqual(b2.bulan[12], { bulan: '2027-01', income: 0, belum: { jumlah: 1, nominal: 15000 }, pelanggan_baru: 1 });
  assert.strictEqual(b2.semua.pelanggan_baru, 1);
});
