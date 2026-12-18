const test = require('node:test');
const assert = require('node:assert');
const { loadGas, post, bootOwner } = require('./gas-harness.js');

test('setup creates all sheets and is idempotent', () => {
  const ctx = loadGas();
  ctx.setup(); ctx.setup();
  for (const n of Object.keys(ctx.SHEETS)) assert.ok(ctx.__sheets[n], 'missing sheet ' + n);
  assert.strictEqual(ctx.dbAll('Users').length, 1);
  assert.strictEqual(ctx.dbAll('Branches').length, 1);
  assert.strictEqual(Number(ctx.getSettings().batas_hari_terlambat), 7);
});

test('setup() rerun on a running app keeps every existing row (no data loss)', () => {
  const { ctx, token } = bootOwner();
  const ok = r => { assert.ok(r.ok, r.error); return r.data; };
  ok(post(ctx, 'saveSettings', { nama_usaha: 'Laundry Asli', diskon_member_persen: 15 }, token));
  const cat = ok(post(ctx, 'saveCategory', { nama: 'Kiloan' }, token));
  const it = ok(post(ctx, 'saveItem', { category_id: cat.category_id, nama: 'Cuci', satuan: 'KG', harga_standar: 7000,
    harga_express: 10000, est_hari_standar: 3, est_hari_express: 1 }, token));
  const c = ok(post(ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, token));
  ok(post(ctx, 'createOrder', { customer_id: c.customer_id, layanan: 'STANDAR', lines: [{ item_id: it.item_id, qty: 2 }] }, token));
  const before = JSON.stringify(Object.fromEntries(Object.entries(ctx.__sheets).map(([n, sh]) => [n, sh.data])));
  ctx.setup();
  const after = JSON.stringify(Object.fromEntries(Object.entries(ctx.__sheets).map(([n, sh]) => [n, sh.data])));
  assert.strictEqual(after, before);
  ctx.dbReset_();
  assert.strictEqual(ctx.getSettings().nama_usaha, 'Laundry Asli');
});

test('login owner ok, wrong password rejected', () => {
  const { ctx, token, user } = bootOwner();
  assert.ok(token);
  assert.strictEqual(user.role, 'OWNER');
  assert.strictEqual(user.password_hash, undefined);
  const bad = post(ctx, 'login', { username: 'owner', password: 'salah' });
  assert.deepStrictEqual(bad, { ok: false, error: 'Username atau password salah' });
});

test('requireUser_ and branchScope_', () => {
  const { ctx, token } = bootOwner();
  assert.throws(() => ctx.requireUser_('nope'), /Sesi habis/);
  const kasir = ctx.dbInsert('Users', { username: 'k1', nama: 'Kasir', role: 'KASIR', branch_id: 'B1', aktif: true });
  ctx.__cache.set('sess_tk', JSON.stringify({ user_id: kasir.user_id }));
  assert.throws(() => ctx.requireUser_('tk', ['OWNER']), /Akses ditolak/);
  const k = ctx.requireUser_('tk');
  assert.strictEqual(ctx.branchScope_(k, 'B2'), 'B1');
  const o = ctx.requireUser_(token, ['OWNER']);
  assert.strictEqual(ctx.branchScope_(o, 'B2'), 'B2');
  assert.strictEqual(ctx.branchScope_(o, ''), null);
  ctx.dbUpdate('Users', kasir.user_id, { aktif: false });
  assert.throws(() => ctx.requireUser_('tk'), /Sesi habis/);
});

test('logout ends session; unknown action and bad JSON handled', () => {
  const { ctx, token } = bootOwner();
  assert.strictEqual(post(ctx, 'logout', {}, token).ok, true);
  assert.match(post(ctx, 'logout', {}, token).error, /Sesi habis/);
  assert.deepStrictEqual(post(ctx, 'hack', {}), { ok: false, error: 'Aksi tidak dikenal' });
  const raw = JSON.parse(ctx.doPost({ postData: { contents: 'not json' } }).getContent());
  assert.strictEqual(raw.ok, false);
});

test('changePassword', () => {
  const { ctx, token } = bootOwner();
  assert.match(post(ctx, 'changePassword', { old_password: 'x', new_password: 'baru1234' }, token).error, /Password lama salah/);
  assert.match(post(ctx, 'changePassword', { old_password: 'owner123', new_password: '12' }, token).error, /minimal 6/);
  assert.strictEqual(post(ctx, 'changePassword', { old_password: 'owner123', new_password: 'baru1234' }, token).ok, true);
  assert.strictEqual(post(ctx, 'login', { username: 'owner', password: 'baru1234' }).ok, true);
});
