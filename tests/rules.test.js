const test = require('node:test');
const assert = require('node:assert');
const { nextNota, canTransition, daysSince, isOverdue } = require('../api/Rules.js');

test('nextNota numbering per branch per day', () => {
  assert.strictEqual(nextNota('CB1', '20261215', []), 'CB1-20261215-001');
  assert.strictEqual(nextNota('CB1', '20261215', ['CB1-20261215-009', 'CB2-20261215-020', 'CB1-20261214-050']), 'CB1-20261215-010');
});

test('canTransition only forward one step, DIAMBIL needs LUNAS', () => {
  assert.strictEqual(canTransition('DITERIMA', 'PROSES', 'BELUM').ok, true);
  assert.strictEqual(canTransition('DITERIMA', 'SELESAI', 'BELUM').ok, false);
  assert.strictEqual(canTransition('PROSES', 'DITERIMA', 'LUNAS').ok, false);
  assert.deepStrictEqual(canTransition('SELESAI', 'DIAMBIL', 'BELUM'), { ok: false, reason: 'Order belum lunas' });
  assert.strictEqual(canTransition('SELESAI', 'DIAMBIL', 'LUNAS').ok, true);
  assert.strictEqual(canTransition('DIAMBIL', 'DIAMBIL', 'LUNAS').ok, false);
});

test('daysSince counts WIB calendar days', () => {
  // 23:30 WIB on 14 Dec -> 00:30 WIB on 15 Dec is 1 day
  assert.strictEqual(daysSince(new Date('2026-12-14T16:30:00Z'), new Date('2026-12-14T17:30:00Z')), 1);
  assert.strictEqual(daysSince(new Date('2026-12-07T03:00:00Z'), new Date('2026-12-15T03:00:00Z')), 8);
});

test('isOverdue only SELESAI beyond batas', () => {
  const now = new Date('2026-12-15T03:00:00Z');
  assert.strictEqual(isOverdue({ status: 'SELESAI', tgl_selesai: '2026-12-07T03:00:00Z' }, now, 7), true);
  assert.strictEqual(isOverdue({ status: 'SELESAI', tgl_selesai: '2026-12-08T03:00:00Z' }, now, 7), false);
  assert.strictEqual(isOverdue({ status: 'DIAMBIL', tgl_selesai: '2026-12-01T03:00:00Z' }, now, 7), false);
});
