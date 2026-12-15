/** Perhitungan harga. [pure] */
if (typeof require !== 'undefined') {
  var parseNumber = require('./Util.js').parseNumber;
  var LAYANAN = require('./Config.js').LAYANAN;
}

function positive_(v) {
  var n = parseNumber(v);
  if (!(n > 0)) throw new Error('Jumlah harus lebih dari 0');
  return n;
}

function round2_(n) { return Math.round(n * 100) / 100; }

/** Hitung satu baris order dari item master dan input kasir. */
function calcLine(item, input, layanan) {
  if (LAYANAN.indexOf(layanan) < 0) throw new Error('Layanan tidak valid');
  input = input || {};
  var harga = Number(layanan === 'EXPRESS' ? item.harga_express : item.harga_standar);
  var panjang = '', lebar = '', qty;
  if (item.satuan === 'METER') {
    panjang = positive_(input.panjang);
    lebar = positive_(input.lebar);
    qty = round2_(panjang * lebar);
  } else {
    qty = positive_(input.qty);
  }
  return {
    item_id: item.item_id, nama_item: item.nama, satuan: item.satuan,
    qty: qty, panjang: panjang, lebar: lebar,
    harga_satuan: harga, subtotal: Math.round(qty * harga)
  };
}

/** Total order dengan diskon member. */
function calcOrder(lines, isMember, diskonPersen) {
  var subtotal = lines.reduce(function (s, l) { return s + Number(l.subtotal); }, 0);
  var persen = isMember ? Number(diskonPersen) || 0 : 0;
  var diskon = Math.round(subtotal * persen / 100);
  return { subtotal: subtotal, diskon_persen: persen, diskon_rp: diskon, total: subtotal - diskon };
}

/** Estimasi selesai = tglMasuk + max hari item sesuai layanan. */
function estimateDone(tglMasuk, items, layanan) {
  var key = layanan === 'EXPRESS' ? 'est_hari_express' : 'est_hari_standar';
  var days = items.reduce(function (m, it) { return Math.max(m, Number(it[key]) || 0); }, 0);
  return new Date(new Date(tglMasuk).getTime() + days * 86400000);
}

if (typeof module !== 'undefined') module.exports = { calcLine, calcOrder, estimateDone };
