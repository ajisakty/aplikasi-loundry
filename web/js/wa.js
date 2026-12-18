/**
 * Pesan WhatsApp (teks chat, tanpa link/file). Disusun di browser lalu dibuka lewat link wa.me
 * (kasir menekan kirim). Pengiriman otomatis tanpa kasir butuh API berbayar (Fonnte / WA Cloud API);
 * buildWaMessage bisa dipakai ulang di sana.
 */
(function (root) {
  var receiptText = root.receiptText || (typeof require !== 'undefined' ? require('./escpos.js').receiptText : null);

  function rupiah(n) {
    return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function tgl(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * c: {nama_usaha, cabang, nama, no_nota, total, status_bayar, estimasi_selesai, hari_terlambat, struk}
   * DITERIMA/SELESAI/DIAMBIL menyertakan struk (blok ``` = huruf monospace di WhatsApp).
   */
  function buildWaMessage(event, c) {
    var head = '*' + c.nama_usaha + ' - ' + c.cabang + '*\n' + 'Halo ' + c.nama + ',\n\n';
    var nota = 'No. Nota: ' + c.no_nota + '\n';
    var total = 'Total: ' + rupiah(c.total) + ' (' + (c.status_bayar === 'LUNAS' ? 'Lunas' : 'Belum lunas') + ')\n';
    var body, withStruk = true;
    switch (event) {
      case 'DITERIMA':
        body = 'Cucian Anda sudah kami terima. Estimasi selesai: ' + tgl(c.estimasi_selesai) + '.\n'; break;
      case 'PROSES':
        body = 'Cucian Anda sedang kami proses.\n' + nota; withStruk = false; break;
      case 'SELESAI':
        body = 'Cucian Anda sudah selesai dan siap diambil.\n'; break;
      case 'DIAMBIL':
        body = 'Cucian Anda sudah diambil. Terima kasih telah menggunakan layanan kami.\n'; break;
      case 'PENGINGAT':
        body = 'Cucian Anda sudah selesai sejak ' + c.hari_terlambat + ' hari yang lalu dan belum diambil. ' +
          'Mohon segera diambil ya.\n' + nota + total; withStruk = false; break;
      default:
        throw new Error('Event tidak dikenal: ' + event);
    }
    if (withStruk && c.struk) body += '\n```\n' + c.struk + '\n```';
    else if (withStruk) body += nota + total;
    return (head + body).replace(/\n+$/, '');
  }

  function waUrl(noWa, text) {
    return 'https://wa.me/' + noWa + '?text=' + encodeURIComponent(text);
  }

  /** Link WA untuk satu order. full = {order, items, customer, branch, kasir}; settings dari bootstrap. */
  function waOrderUrl(full, event, settings) {
    var o = full.order, c = full.customer || {};
    var text = buildWaMessage(event, {
      nama_usaha: (settings || {}).nama_usaha || '', cabang: (full.branch || {}).nama || '', nama: c.nama,
      no_nota: o.no_nota, total: o.total, status_bayar: o.status_bayar, estimasi_selesai: o.estimasi_selesai,
      struk: receiptText({ settings: settings, branch: full.branch, kasir: full.kasir, customer: c, order: o, items: full.items })
    });
    return waUrl(c.no_wa, text);
  }

  root.buildWaMessage = buildWaMessage;
  root.waUrl = waUrl;
  root.waOrderUrl = waOrderUrl;
  if (typeof module !== 'undefined') module.exports = { buildWaMessage: buildWaMessage, waUrl: waUrl, waOrderUrl: waOrderUrl };
})(typeof window !== 'undefined' ? window : this);
