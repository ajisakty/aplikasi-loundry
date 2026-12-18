/**
 * Struk teks ESC/POS untuk printer thermal Bluetooth lewat aplikasi RawBT (Android).
 * Dialog cetak browser hanya menampilkan printer WiFi/print service; RawBT menerima data
 * mentah dari link intent: dan mengirimkannya langsung ke printer Bluetooth.
 * data = {settings, branch, kasir, customer, order, items} (sama dengan renderReceipt di api/Receipt.js).
 */
(function (root) {
  var ESC = '\x1b', GS = '\x1d';
  var INIT = ESC + '@', LEFT = ESC + 'a\x00', CENTER = ESC + 'a\x01';
  var BOLD = ESC + 'E\x01', NOBOLD = ESC + 'E\x00';
  var BIG = GS + '!\x11', NORMAL = GS + '!\x00';
  var CUT = GS + 'VA\x03'; // feed + potong (diabaikan printer tanpa pemotong)

  /** Printer thermal hanya aman untuk ASCII: hilangkan aksen, ganti simbol. */
  function ascii(s) {
    return String(s == null ? '' : s).replace(/²/g, '2').replace(/×/g, 'x')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7e]/g, '?');
  }

  function wrap(text, cols) {
    var out = [], line = '';
    ascii(text).split(' ').forEach(function (w) {
      while (w.length > cols) { if (line) { out.push(line); line = ''; } out.push(w.slice(0, cols)); w = w.slice(cols); }
      if (!w) return;
      if (!line) line = w;
      else if (line.length + 1 + w.length <= cols) line += ' ' + w;
      else { out.push(line); line = w; }
    });
    if (line) out.push(line);
    return out;
  }

  /** Kiri rata kiri, kanan rata kanan; bila tidak muat, kanan pindah ke baris berikutnya. */
  function row(left, right, cols) {
    left = ascii(left); right = ascii(right);
    if (left.length + 1 + right.length <= cols) return left + ' '.repeat(cols - left.length - right.length) + right + '\n';
    return wrap(left, cols).concat(wrap(right, cols).map(function (r) { return ' '.repeat(cols - r.length) + r; }))
      .join('\n') + '\n';
  }

  function num(n) {
    var v = Math.round(Number(n) * 100) / 100;
    var p = String(Math.abs(v)).split('.');
    return (v < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : '');
  }

  function fmt(iso, withTime) {
    if (!iso) return '-';
    var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
      .reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
    return p.day + '/' + p.month + '/' + p.year + (withTime ? ' ' + p.hour + ':' + p.minute : '');
  }

  var ESCPOS = { INIT: INIT, LEFT: LEFT, CENTER: CENTER, BOLD: BOLD, NOBOLD: NOBOLD, BIG: BIG, NORMAL: NORMAL, CUT: CUT };
  var PLAIN = { INIT: '', LEFT: '', CENTER: '', BOLD: '', NOBOLD: '', BIG: '', NORMAL: '', CUT: '' };

  function centerText(t, cols) {
    return wrap(t, cols).map(function (l) { return ' '.repeat(Math.floor((cols - l.length) / 2)) + l; }).join('\n') + '\n';
  }

  /** Isi struk; K = kode ESC/POS (printer) atau PLAIN (teks biasa, rata tengah dengan spasi). */
  function build(data, K, cols) {
    var s = data.settings || {}, b = data.branch || {}, o = data.order, c = data.customer || {};
    var plain = K === PLAIN;
    var hr = '-'.repeat(cols) + '\n';
    var center = plain ? function (t) { return centerText(t, cols); } : function (t) { return wrap(t, cols).join('\n') + '\n'; };
    var title = String(s.nama_usaha || '').toUpperCase();
    var out = K.INIT + K.CENTER + K.BOLD + K.BIG + (plain ? centerText(title, cols) : wrap(title, cols / 2).join('\n') + '\n') + K.NORMAL + K.NOBOLD;
    out += center(b.nama);
    if (b.alamat) out += center(b.alamat);
    if (b.telp) out += center('Telp ' + b.telp);
    out += K.LEFT + hr;
    out += row('No', o.no_nota, cols) + row('Tgl', fmt(o.tgl_masuk, true), cols) + row('Kasir', data.kasir, cols) +
      row('Plg', c.nama, cols) + row('Layanan', o.layanan, cols) + hr;
    (data.items || []).forEach(function (it) {
      var detail = it.satuan === 'METER'
        ? num(it.panjang) + 'x' + num(it.lebar) + 'm=' + num(it.qty) + 'm2 x ' + num(it.harga_satuan)
        : num(it.qty) + ' ' + (it.satuan === 'KG' ? 'kg' : 'pcs') + ' x ' + num(it.harga_satuan);
      out += wrap(it.nama_item, cols).join('\n') + '\n' + row('  ' + detail, num(it.subtotal), cols);
    });
    out += hr + row('Subtotal', num(o.subtotal), cols);
    if (Number(o.diskon_rp) > 0) out += row('Diskon member ' + num(o.diskon_persen) + '%', '-' + num(o.diskon_rp), cols);
    out += K.BOLD + row('TOTAL', num(o.total), cols);
    out += row('Status', o.status_bayar === 'LUNAS' ? 'LUNAS' + (o.metode_bayar ? ' (' + o.metode_bayar + ')' : '') : 'BELUM LUNAS', cols) + K.NOBOLD;
    out += hr + row('Est. selesai', fmt(o.estimasi_selesai, false), cols) + hr;
    if (s.footer_nota) out += K.CENTER + center(s.footer_nota) + K.LEFT;
    return plain ? out.replace(/\n+$/, '') : out + '\n\n\n' + K.CUT;
  }

  function receiptEscpos(data) {
    return build(data, ESCPOS, Number((data.branch || {}).lebar_struk) === 80 ? 48 : 32);
  }

  /** Struk teks polos 32 kolom (untuk chat WhatsApp, ditampilkan monospace). */
  function receiptText(data) {
    return build(data, PLAIN, 32);
  }

  /** Link intent: Android membuka RawBT (atau Play Store bila belum terpasang). */
  function rawbtUrl(data) {
    return 'intent:base64,' + btoa(receiptEscpos(data)) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
  }

  root.receiptEscpos = receiptEscpos;
  root.receiptText = receiptText;
  root.rawbtUrl = rawbtUrl;
  if (typeof module !== 'undefined') module.exports = { receiptEscpos: receiptEscpos, receiptText: receiptText, rawbtUrl: rawbtUrl };
})(typeof window !== 'undefined' ? window : this);
