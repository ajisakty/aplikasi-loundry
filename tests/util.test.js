const test = require('node:test');
const assert = require('node:assert');
const { parseNumber, normalizeWa, formatRupiah, dateKey } = require('../api/Util.js');

test('parseNumber accepts comma decimals and trims', () => {
  assert.strictEqual(parseNumber('2,5'), 2.5);
  assert.strictEqual(parseNumber(' 3 '), 3);
  assert.strictEqual(parseNumber(4), 4);
  assert.ok(isNaN(parseNumber('abc')));
  assert.ok(isNaN(parseNumber('')));
});

test('normalizeWa converts to 62 format', () => {
  assert.strictEqual(normalizeWa('0812-3456-789'), '628123456789');
  assert.strictEqual(normalizeWa('+62 812 3456 789'), '628123456789');
  assert.strictEqual(normalizeWa('8123456789'), '628123456789');
  assert.throws(() => normalizeWa('0812'), /Nomor WA tidak valid/);
});

test('formatRupiah', () => {
  assert.strictEqual(formatRupiah(12500), 'Rp 12.500');
  assert.strictEqual(formatRupiah(0), 'Rp 0');
});

test('dateKey uses Asia/Jakarta', () => {
  assert.strictEqual(dateKey(new Date('2026-12-14T17:30:00Z')), '20261215');
});
