const test = require('node:test');
const assert = require('node:assert');
const { start } = require('../dev/server.js');

test('dev server: PDF link from createPdf opens the receipt', async () => {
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
    const url = await call('createPdf', { order_id: order.order_id }, token);
    assert.match(url, /^\/dev-files\//);
    const res = await fetch(base + url);
    assert.strictEqual(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.ok((await res.text()).includes(order.no_nota));
    assert.strictEqual((await fetch(base + '/dev-files/nope')).status, 404);
  } finally {
    server.close();
  }
});
