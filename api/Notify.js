/**
 * Pesan WhatsApp. [pure]
 * Pengiriman memakai link wa.me (kasir menekan kirim). Untuk beralih ke API berbayar
 * (Fonnte / WA Cloud API), ganti waLink pemanggil dengan fungsi pengirim baru yang
 * memakai buildWaMessage yang sama.
 */
if (typeof require !== 'undefined') { var formatRupiah = require('./Util.js').formatRupiah; }

function buildWaMessage(event, c) {
  var head = '*' + c.nama_usaha + ' - ' + c.cabang + '*\n' + 'Halo ' + c.nama + ',\n\n';
  var nota = 'No. Nota: ' + c.no_nota + '\n';
  var total = 'Total: ' + formatRupiah(c.total) + ' (' + (c.status_bayar === 'LUNAS' ? 'Lunas' : 'Belum lunas') + ')\n';
  var link = c.pdf_url ? '\nNota: ' + c.pdf_url + '\n' : '';
  var body;
  switch (event) {
    case 'DITERIMA':
      body = 'Cucian Anda sudah kami terima.\n' + nota + total + 'Estimasi selesai: ' + c.estimasi_selesai + '\n'; break;
    case 'PROSES':
      body = 'Cucian Anda sedang kami proses.\n' + nota; break;
    case 'SELESAI':
      body = 'Cucian Anda sudah selesai dan siap diambil.\n' + nota + total; break;
    case 'DIAMBIL':
      body = 'Cucian Anda sudah diambil. Terima kasih telah menggunakan layanan kami.\n' + nota; break;
    case 'PENGINGAT':
      body = 'Cucian Anda sudah selesai sejak ' + c.hari_terlambat + ' hari yang lalu dan belum diambil. ' +
        'Mohon segera diambil ya.\n' + nota + total; break;
    default:
      throw new Error('Event tidak dikenal: ' + event);
  }
  return head + body + link;
}

function waLink(noWa, text) {
  return 'https://wa.me/' + noWa + '?text=' + encodeURIComponent(text);
}

if (typeof module !== 'undefined') module.exports = { buildWaMessage, waLink };
