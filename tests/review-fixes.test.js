const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { post, ok, seedBasic, loadGas } = require('./gas-harness.js');
const { parseMoney, normalizeWa } = require('../api/Util.js');
const { renderReceipt } = require('../api/Receipt.js');

function withCust() {
  const s = seedBasic();
  s.cust = ok(post(s.ctx, 'saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, s.k1));
  s.mk = (extra) => post(s.ctx, 'createOrder', { customer_id: s.cust.customer_id, layanan: 'STANDAR',
    lines: [{ item_id: s.kg.item_id, qty: 1 }, { item_id: s.pcs.item_id, qty: 1 }], bayar_sekarang: false, ...extra }, s.k1);
  return s;
}

test('C1: createOrder works when OrderItems sheet is at its row limit', () => {
  const s = withCust();
  ok(s.mk());
  const sh = s.ctx.__sheets.OrderItems;
  sh.maxRows = sh.data.length; // sheet full, like a 1000-row sheet with 1000 rows
  const r = s.mk();
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(s.ctx.dbAll('OrderItems').length, 4);
});

test('I2: withLock flushes before releasing the lock', () => {
  const s = withCust();
  s.ctx.__events.length = 0;
  ok(s.mk());
  const ev = s.ctx.__events.filter(e => e === 'flush' || e === 'release');
  assert.deepStrictEqual(ev.slice(-2), ['flush', 'release']);
});

test('I3: dbUpdate writes only patched cells (no lost update from stale row)', () => {
  const s = withCust();
  const o = ok(s.mk()).order;
  s.ctx.dbFind('Orders', o.order_id); // memoize stale copy
  const sh = s.ctx.__sheets.Orders;
  const statusCol = s.ctx.SHEETS.Orders.indexOf('status');
  const row = sh.data.findIndex(r => r[0] === o.order_id);
  sh.data[row][statusCol] = 'PROSES'; // concurrent write by another request
  s.ctx.dbUpdate('Orders', o.order_id, { pdf_url: 'https://x' });
  assert.strictEqual(sh.data[row][statusCol], 'PROSES');
});

test('I4: payment invalidates cached PDF', () => {
  const s = withCust();
  const o = ok(s.mk()).order;
  const u1 = ok(post(s.ctx, 'createPdf', { order_id: o.order_id }, s.k1));
  ok(post(s.ctx, 'payOrder', { order_id: o.order_id, metode_bayar: 'TUNAI' }, s.k1));
  const u2 = ok(post(s.ctx, 'createPdf', { order_id: o.order_id }, s.k1));
  assert.notStrictEqual(u1, u2);
  assert.strictEqual(s.ctx.__files.length, 2);
});

test('I5: leading formula characters stored as text', () => {
  const s = withCust();
  const o = ok(s.mk({ catatan: '=SUM(1)' })).order;
  const raw = s.ctx.__sheets.Orders.data.find(r => r[0] === o.order_id)[s.ctx.SHEETS.Orders.indexOf('catatan')];
  assert.strictEqual(raw, "'=SUM(1)");
  assert.strictEqual(ok(post(s.ctx, 'getOrder', { order_id: o.order_id }, s.k1)).order.catatan, '=SUM(1)');
  for (const c of ['nama', 'alamat', 'catatan', 'nama_item']) assert.ok(s.ctx.TEXT_COLS.includes(c), c);
});

test('I6: money input with thousand dots', () => {
  assert.strictEqual(parseMoney('15.000'), 15000);
  assert.strictEqual(parseMoney('1.250.000'), 1250000);
  assert.strictEqual(parseMoney('7000'), 7000);
  assert.strictEqual(parseMoney(7000), 7000);
  assert.ok(isNaN(parseMoney('abc')));
  const s = withCust();
  const it = ok(post(s.ctx, 'saveItem', { ...s.kg, harga_standar: '15.000', harga_express: '20.000' }, s.token));
  assert.strictEqual(it.harga_standar, 15000);
});

test('I7: receipt uses table rows, no flexbox, valid @page', () => {
  const html = renderReceipt({ settings: {}, branch: { lebar_struk: 58 }, kasir: 'K', customer: { nama: 'B' },
    order: { no_nota: 'N', tgl_masuk: '2026-12-15T03:00:00Z', estimasi_selesai: '2026-12-16T03:00:00Z', layanan: 'STANDAR',
      subtotal: 1, diskon_rp: 0, total: 1, status_bayar: 'BELUM' }, items: [] });
  assert.ok(!html.includes('display:flex'));
  assert.ok(html.includes('<table'));
  assert.ok(!/size:\s*\d+mm auto/.test(html));
});

test('I8: master list keys and titles are per-tab', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.ok(!html.includes(':key="row.item_id || row.category_id || row.branch_id || row.user_id"'));
  assert.ok(!html.includes("(form.item_id || form.category_id || form.branch_id || form.user_id ? 'Edit '"));
});

test('I9: failed logins slow down but never lock out the real owner', () => {
  const ctx = loadGas(); ctx.setup();
  for (let i = 0; i < 8; i++) post(ctx, 'login', { username: 'owner', password: 'x' });
  assert.ok(ctx.__events.some(e => e.startsWith('sleep:')));
  assert.strictEqual(post(ctx, 'login', { username: 'owner', password: 'owner123' }).ok, true);
});

test('I10: +62 followed by 0 normalized', () => {
  assert.strictEqual(normalizeWa('+62 0812 3456 789'), '628123456789');
  assert.strictEqual(normalizeWa('620812345678'), '62812345678');
});

test('I11: api.js handles non-JSON responses', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'api.js'), 'utf8');
  assert.match(js, /Respons server tidak valid/);
});

test('I5b: only = + - @ prefixes are escaped (not digits)', () => {
  const ctx = loadGas();
  assert.strictEqual(ctx.cellIn_('0abc-123'), '0abc-123');
  assert.strictEqual(ctx.cellIn_('9'), '9');
  assert.strictEqual(ctx.cellIn_('-x'), "'-x");
  assert.strictEqual(ctx.cellIn_('+62'), "'+62");
  assert.strictEqual(ctx.cellIn_('@a'), "'@a");
  assert.strictEqual(ctx.cellIn_(5), 5);
});
