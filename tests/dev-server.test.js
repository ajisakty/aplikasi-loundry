const test = require('node:test');
const assert = require('node:assert');
const { start } = require('../dev/server.js');

test('dev server: API works, serves the app and the vendored PDF library', async () => {
  const server = await start(0, { quiet: true });
  const base = 'http://localhost:' + server.address().port;
  const call = async (action, payload, token) => {
    const r = await (await fetch(base + '/api', { method: 'POST', body: JSON.stringify({ action, payload, token }) })).json();
    if (!r.ok) throw new Error(r.error);
    return r.data;
  };
  try {
    const { token } = await call('login', { username: 'owner', password: 'owner123' });
    const cat = await call('saveCategory', { nama: 'Kiloan' }, token);
    const item = await call('saveItem', { category_id: cat.category_id, nama: 'Cuci', satuan: 'KG', harga_standar: 7000,
      harga_express: 10000, est_hari_standar: 3, est_hari_express: 1 }, token);
    const cust = await call('saveCustomer', { nama: 'Budi', no_wa: '08123456789' }, token);
    const { order } = await call('createOrder', { customer_id: cust.customer_id, layanan: 'STANDAR',
      lines: [{ item_id: item.item_id, qty: 2 }], bayar_sekarang: false }, token);
    assert.ok((await call('receiptHtml', { order_id: order.order_id }, token)).includes(order.no_nota));
    const page = await (await fetch(base + '/')).text();
    for (const js of ['js/escpos.js', 'js/wa.js', 'js/invoice-pdf.js']) assert.ok(page.includes(js), 'missing ' + js);
    const lib = await fetch(base + '/vendor/jspdf.umd.min.js');
    assert.strictEqual(lib.status, 200);
    assert.match(lib.headers.get('content-type'), /javascript/);
    assert.strictEqual((await fetch(base + '/dev-files/x')).status, 404);
  } finally {
    server.close();
  }
});
