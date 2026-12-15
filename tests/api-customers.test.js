const test = require('node:test');
const assert = require('node:assert');
const { post, ok, seedBasic } = require('./gas-harness.js');

test('save normalizes WA, rejects duplicates, search works', () => {
  const { ctx, k1 } = seedBasic();
  const c = ok(post(ctx, 'saveCustomer', { nama: 'Budi', no_wa: '0812-3456-789', alamat: 'Jl. Mawar' }, k1));
  assert.strictEqual(c.no_wa, '628123456789');
  assert.match(post(ctx, 'saveCustomer', { nama: 'Budi 2', no_wa: '+62 812 3456 789' }, k1).error, /Nomor WA sudah terdaftar/);
  assert.match(post(ctx, 'saveCustomer', { nama: '', no_wa: '0811111111' }, k1).error, /Nama wajib/);
  ok(post(ctx, 'saveCustomer', { nama: 'Sari', no_wa: '0813000000' }, k1));
  assert.deepStrictEqual(ok(post(ctx, 'searchCustomers', { q: 'bud' }, k1)).map(x => x.nama), ['Budi']);
  assert.deepStrictEqual(ok(post(ctx, 'searchCustomers', { q: '0812345' }, k1)).map(x => x.nama), ['Budi']);
  assert.strictEqual(ok(post(ctx, 'searchCustomers', { q: '' }, k1)).length, 2);
  // edit keeps same number allowed
  ok(post(ctx, 'saveCustomer', { ...c, alamat: 'Jl. Melati' }, k1));
});

test('only owner can set member', () => {
  const { ctx, token, k1 } = seedBasic();
  const c = ok(post(ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789', is_member: true }, k1));
  assert.strictEqual(c.is_member, false);
  const m = ok(post(ctx, 'saveCustomer', { ...c, is_member: true }, token));
  assert.strictEqual(m.is_member, true);
  const e = ok(post(ctx, 'saveCustomer', { ...m, is_member: false, nama: 'Budi S' }, k1));
  assert.strictEqual(e.is_member, true);
});

test('search requires login', () => {
  const { ctx } = seedBasic();
  assert.match(post(ctx, 'searchCustomers', { q: '' }).error, /Sesi habis/);
});
