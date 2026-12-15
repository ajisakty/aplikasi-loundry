/** Struk gaya minimarket (HTML untuk printer thermal & PDF). [pure] */
if (typeof require !== 'undefined') {
  var U_ = require('./Util.js');
  var numId = U_.numId, dateTimeId = U_.dateTimeId, dateId = U_.dateId;
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function row_(left, right, cls) {
  return '<table class="r' + (cls ? ' ' + cls : '') + '"><tr><td>' + left + '</td><td class="v">' + right + '</td></tr></table>';
}

/**
 * data: {settings, branch, kasir, customer, order, items}
 */
function renderReceipt(data) {
  var s = data.settings || {}, b = data.branch || {}, o = data.order, c = data.customer || {};
  var width = Number(b.lebar_struk) === 80 ? 80 : 58;
  var lines = (data.items || []).map(function (it) {
    var detail;
    if (it.satuan === 'METER') detail = numId(it.panjang) + ' x ' + numId(it.lebar) + ' m = ' + numId(it.qty) + ' m² x ' + numId(it.harga_satuan);
    else detail = numId(it.qty) + ' ' + (it.satuan === 'KG' ? 'kg' : 'pcs') + ' x ' + numId(it.harga_satuan);
    return '<div>' + esc_(it.nama_item) + '</div>' + row_('&nbsp;&nbsp;' + detail, numId(it.subtotal));
  }).join('');
  var lunas = o.status_bayar === 'LUNAS';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<title>' + esc_(o.no_nota) + '</title><style>' +
    '@page{margin:0}' +
    '*{box-sizing:border-box}body{margin:0;background:#fff;color:#000}' +
    '.p{width:' + width + 'mm;padding:2mm 3mm;font:' + (width === 80 ? '12px' : '10.5px') + '/1.35 "Courier New",monospace}' +
    '.c{text-align:center}.b{font-weight:bold}.big{font-size:1.25em}hr{border:0;border-top:1px dashed #000;margin:4px 0}' +
    '.r{width:100%;border-collapse:collapse}.r td{padding:0;vertical-align:top}.r td.v{text-align:right;white-space:nowrap;padding-left:6px}' +
    '</style></head><body><div class="p">' +
    '<div class="c b big">' + esc_(String(s.nama_usaha || '').toUpperCase()) + '</div>' +
    '<div class="c">' + esc_(b.nama) + '</div>' +
    (b.alamat ? '<div class="c">' + esc_(b.alamat) + '</div>' : '') +
    (b.telp ? '<div class="c">Telp ' + esc_(b.telp) + '</div>' : '') +
    '<hr>' +
    row_('No', esc_(o.no_nota)) +
    row_('Tgl', dateTimeId(o.tgl_masuk)) +
    row_('Kasir', esc_(data.kasir)) +
    row_('Plg', esc_(c.nama)) +
    row_('Layanan', esc_(o.layanan)) +
    '<hr>' + lines + '<hr>' +
    row_('Subtotal', numId(o.subtotal)) +
    (Number(o.diskon_rp) > 0 ? row_('Diskon member ' + numId(o.diskon_persen) + '%', '-' + numId(o.diskon_rp)) : '') +
    row_('<b class="big">TOTAL</b>', '<b class="big">' + numId(o.total) + '</b>') +
    row_('Status', lunas ? 'LUNAS' + (o.metode_bayar ? ' (' + esc_(o.metode_bayar) + ')' : '') : 'BELUM LUNAS', 'b') +
    '<hr>' +
    row_('Est. selesai', dateId(o.estimasi_selesai)) +
    '<hr>' +
    '<div class="c">' + esc_(s.footer_nota || '') + '</div>' +
    '</div></body></html>';
}

if (typeof module !== 'undefined') module.exports = { renderReceipt, esc_ };
