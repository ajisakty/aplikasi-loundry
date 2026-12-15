const test = require('node:test');
const assert = require('node:assert');
const { post, bootOwner } = require('./gas-harness.js');

function ok(r) { if (!r.ok) throw new Error(r.error); return r.data; }

function seed() {
  const s = bootOwner();
  const { ctx, token } = s;
  s.b1 = ctx.dbAll('Branches')[0];
  s.b2 = ok(post(ctx, 'saveBranch', { nama: 'Cabang 2', kode_nota: 'cb2', lebar_struk: 80, aktif: true }, token));
  ok(post(ctx, 'saveUser', { username: 'kasir1', nama: 'Kasir 1', role: 'KASIR', branch_id: s.b1.branch_id, password: 'kasir123', aktif: true }, token));
  s.kasirToken = ok(post(ctx, 'login', { username: 'kasir1', password: 'kasir123' })).token;
  s.cat = ok(post(ctx, 'saveCategory', { nama: 'Kiloan', aktif: true }, token));
  return s;
}

test('owner manages branches, users, categories, items, settings', () => {
  const { ctx, token, b2, cat } = seed();
  assert.strictEqual(b2.kode_nota, 'CB2');
  const it = ok(post(ctx, 'saveItem', { category_id: cat.category_id, nama: 'Cuci Setrika', satuan: 'KG',
    harga_standar: '7000', harga_express: '10000', est_hari_standar: 3, est_hari_express: 1, aktif: true }, token));
  assert.strictEqual(it.harga_standar, 7000);
  const edited = ok(post(ctx, 'saveItem', { ...it, harga_standar: 8000 }, token));
  assert.strictEqual(edited.item_id, it.item_id);
  assert.strictEqual(ctx.dbAll('Items').length, 1);
  ok(post(ctx, 'saveSettings', { diskon_member_persen: 15, nama_usaha: 'Bersih Jaya' }, token));
  const boot = ok(post(ctx, 'bootstrap', {}, token));
  assert.strictEqual(Number(boot.settings.diskon_member_persen), 15);
  assert.strictEqual(boot.branches.length, 2);
  const users = ok(post(ctx, 'listUsers', {}, token));
  assert.strictEqual(users.length, 2);
  assert.strictEqual(users[0].password_hash, undefined);
});

test('validation errors', () => {
  const { ctx, token, cat } = seed();
  const base = { category_id: cat.category_id, nama: 'X', satuan: 'KG', harga_standar: 1000, harga_express: 2000, est_hari_standar: 1, est_hari_express: 1 };
  assert.match(post(ctx, 'saveItem', { ...base, satuan: 'LITER' }, token).error, /Satuan tidak valid/);
  assert.match(post(ctx, 'saveItem', { ...base, harga_standar: 0 }, token).error, /Harga harus lebih dari 0/);
  assert.match(post(ctx, 'saveItem', { ...base, category_id: 'nope' }, token).error, /Kategori tidak ditemukan/);
  assert.match(post(ctx, 'saveUser', { username: 'KASIR1', nama: 'Y', role: 'KASIR', branch_id: ctx.dbAll('Branches')[0].branch_id, password: 'abcdef' }, token).error, /Username sudah dipakai/);
  assert.match(post(ctx, 'saveUser', { username: 'kasir9', nama: 'Y', role: 'KASIR', branch_id: 'nope', password: 'abcdef' }, token).error, /Cabang tidak ditemukan/);
  assert.match(post(ctx, 'saveUser', { username: 'kasir9', nama: 'Y', role: 'KASIR', branch_id: ctx.dbAll('Branches')[0].branch_id }, token).error, /Password minimal 6/);
  assert.match(post(ctx, 'saveBranch', { nama: 'Dup', kode_nota: 'CB1' }, token).error, /Kode nota sudah dipakai/);
  assert.match(post(ctx, 'saveSettings', { batas_hari_terlambat: 0 }, token).error, /Batas hari/);
  assert.match(post(ctx, 'saveSettings', { diskon_member_persen: 120 }, token).error, /Diskon/);
});

test('owner cannot deactivate or demote self', () => {
  const { ctx, token, user } = seed();
  assert.match(post(ctx, 'saveUser', { ...user, aktif: false }, token).error, /akun sendiri/);
  assert.match(post(ctx, 'saveUser', { ...user, role: 'KASIR' }, token).error, /akun sendiri/);
});

test('kasir cannot use master actions; bootstrap limited', () => {
  const { ctx, kasirToken, cat, b1 } = seed();
  for (const a of ['saveItem', 'saveBranch', 'saveUser', 'saveCategory', 'saveSettings', 'listUsers']) {
    assert.strictEqual(post(ctx, a, { category_id: cat.category_id }, kasirToken).error, 'Akses ditolak', a);
  }
  const { token } = { token: null };
  ok(post(ctx, 'saveCategory', { nama: 'Mati', aktif: false }, bootOwnerToken(ctx)));
  const boot = ok(post(ctx, 'bootstrap', {}, kasirToken));
  assert.deepStrictEqual(boot.branches.map(b => b.branch_id), [b1.branch_id]);
  assert.ok(boot.categories.every(c => ctx.isTrue_(c.aktif)));
  assert.strictEqual(boot.user.role, 'KASIR');
});

function bootOwnerToken(ctx) { return ok(post(ctx, 'login', { username: 'owner', password: 'owner123' })).token; }
