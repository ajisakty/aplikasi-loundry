const test = require('node:test');
const assert = require('node:assert');
const { buildWaMessage, receiptWa, waUrl, waOrderUrl } = require('../web/js/wa.js');

const ctx = { nama_usaha: 'Laundry Kami', cabang: 'Cabang 1', no_nota: 'CB1-20261215-001', nama: 'Budi',
  total: 90000, status_bayar: 'BELUM', struk: '*DIGITAL RECEIPT*\nKode Nota. CB1-20261215-001' };

const full = {
  settings: { nama_usaha: 'Juragan Laundry', footer_nota: 'Barang hilang atau rusak penggantian 20% dari nota',
    info_pembayaran: 'BCA 6580400173 a/n Maryono\n' },
  branch: { nama: 'Cipondoh', alamat: 'Jl. Swadaya Cipondoh', telp: '0859 6627 8889' },
  kasir: 'Juragan Laundry',
  customer: { nama: 'Wulan', no_wa: '6281398194345' },
  order: { no_nota: 'LND-20261212-006', tgl_masuk: '2026-12-12T03:00:00Z', estimasi_selesai: '2026-12-15T03:00:00Z',
    subtotal: 145000, diskon_persen: 0, diskon_rp: 0, total: 145000, status_bayar: 'BELUM', metode_bayar: '' },
  items: [
    { nama_item: 'Handuk Besar', satuan: 'KG', qty: 2, harga_satuan: 5000, subtotal: 10000 },
    { nama_item: 'Bedcover L', satuan: 'PCS', qty: 1, harga_satuan: 30000, subtotal: 30000 },
    { nama_item: 'Keset', satuan: 'METER', qty: 3, panjang: 2, lebar: 1.5, harga_satuan: 5000, subtotal: 15000 }
  ]
};

test('receiptWa follows the DIGITAL RECEIPT layout in order', () => {
  assert.strictEqual(receiptWa(full), [
    '*DIGITAL RECEIPT*',
    '',
    'Outlet  Juragan Laundry - Cipondoh',
    'Telp  0859 6627 8889',
    'Alamat  Jl. Swadaya Cipondoh',
    'Kasir  Juragan Laundry',
    '',
    'Nama Pelanggan  Wulan',
    'No. Handphone  +6281398194345',
    '',
    'Kode Nota. LND-20261212-006',
    'Tgl. Nota. 12 Desember 2026',
    'Est. Selesai. 15 Desember 2026',
    '',
    'Detail',
    '--------------------------------',
    'Handuk Besar📝 2 kg x Rp 5.000/kg = Rp 10.000',
    '',
    'Bedcover L📝 1 pcs x Rp 30.000/pcs = Rp 30.000',
    '',
    'Keset (2 x 1,5 m)📝 3 m² x Rp 5.000/m² = Rp 15.000',
    '=========================',
    '*Total  Rp 145.000*',
    '=========================',
    'Sisa Tagihan  Rp 145.000',
    '',
    'Barang hilang atau rusak penggantian 20% dari nota',
    'Pembayaran',
    'BCA 6580400173 a/n Maryono'
  ].join('\n'));
});

test('receiptWa: paid order shows zero balance and status, no payment info; discount rows; optional fields hidden', () => {
  const paid = receiptWa({ ...full, branch: { nama: 'Cipondoh' }, settings: { ...full.settings, footer_nota: '' },
    order: { ...full.order, subtotal: 100000, diskon_persen: 10, diskon_rp: 10000, total: 90000, status_bayar: 'LUNAS', metode_bayar: 'QRIS' } });
  assert.ok(paid.includes('Subtotal  Rp 100.000\nDiskon member 10%  -Rp 10.000\n*Total  Rp 90.000*'));
  assert.ok(paid.endsWith('Sisa Tagihan  Rp 0\nStatus  LUNAS (QRIS)'));
  assert.ok(!/Telp|Alamat|Pembayaran/.test(paid));
});

test('status messages: sentence then receipt; PROSES/PENGINGAT stay short; no links', () => {
  assert.strictEqual(buildWaMessage('DITERIMA', ctx), 'Halo Budi, cucian Anda sudah kami terima.\n\n' + ctx.struk);
  assert.match(buildWaMessage('SELESAI', ctx), /^Halo Budi, cucian Anda sudah selesai dan siap diambil\.\n\n\*DIGITAL RECEIPT\*/);
  assert.match(buildWaMessage('DIAMBIL', ctx), /sudah diambil/);
  assert.match(buildWaMessage('SELESAI', { ...ctx, struk: '' }), /Total: Rp 90\.000 \(Belum lunas\)/);
  const p = buildWaMessage('PROSES', ctx);
  assert.match(p, /sedang kami proses/);
  assert.ok(!p.includes('DIGITAL RECEIPT'));
  const r = buildWaMessage('PENGINGAT', { ...ctx, hari_terlambat: 9 });
  assert.match(r, /9 hari/);
  assert.match(r, /Rp 90\.000/);
  for (const ev of ['DITERIMA', 'PROSES', 'SELESAI', 'DIAMBIL']) assert.ok(!/https?:\/\//.test(buildWaMessage(ev, ctx)));
  assert.throws(() => buildWaMessage('X', ctx), /Event tidak dikenal/);
});

test('waUrl encodes text; waOrderUrl sends the digital receipt to the customer number', () => {
  assert.strictEqual(waUrl('628123', 'a b&c'), 'https://wa.me/628123?text=a%20b%26c');
  const url = waOrderUrl(full, 'DITERIMA', full.settings);
  assert.ok(url.startsWith('https://wa.me/6281398194345?text='));
  const text = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(text.startsWith('Halo Wulan, cucian Anda sudah kami terima.\n\n*DIGITAL RECEIPT*'));
  assert.ok(text.includes('Handuk Besar📝 2 kg x Rp 5.000/kg = Rp 10.000'));
});
