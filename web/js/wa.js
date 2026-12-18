/**
 * Pesan WhatsApp (teks chat, tanpa link/file). Disusun di browser lalu dibuka lewat link wa.me
 * (kasir menekan kirim). Pengiriman otomatis tanpa kasir butuh API berbayar (Fonnte / WA Cloud API);
 * buildWaMessage bisa dipakai ulang di sana.
 */
(function (root) {
  function rupiah(n) {
    var v = Math.round(Number(n) || 0);
    return (v < 0 ? '-' : '') + 'Rp ' + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function num(n) {
    var v = Math.round(Number(n) * 100) / 100;
    var p = String(Math.abs(v)).split('.');
    return (v < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : '');
  }

  /** '18 Desember 2026' (WIB). */
  function tglPanjang(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });
  }

  var SATUAN = { KG: 'kg', PCS: 'pcs', METER: 'm²' };

  /**
   * Struk digital untuk chat WA (format mengikuti contoh "DIGITAL RECEIPT").
   * data = {settings, branch, kasir, customer, order, items}
   */
  function receiptWa(data) {
    var s = data.settings || {}, b = data.branch || {}, o = data.order, c = data.customer || {};
    var lunas = o.status_bayar === 'LUNAS';
    var L = ['*DIGITAL RECEIPT*', ''];
    L.push('Outlet  ' + [s.nama_usaha, b.nama].filter(Boolean).join(' - '));
    if (b.telp) L.push('Telp  ' + b.telp);
    if (b.alamat) L.push('Alamat  ' + b.alamat);
    L.push('Kasir  ' + (data.kasir || '-'));
    L.push('');
    L.push('Nama Pelanggan  ' + (c.nama || '-'));
    if (c.no_wa) L.push('No. Handphone  +' + c.no_wa);
    L.push('');
    L.push('Kode Nota. ' + o.no_nota);
    L.push('Tgl. Nota. ' + tglPanjang(o.tgl_masuk));
    if (o.estimasi_selesai) L.push('Est. Selesai. ' + tglPanjang(o.estimasi_selesai));
    L.push('');
    L.push('Detail');
    L.push('--------------------------------');
    (data.items || []).forEach(function (it, i) {
      var u = SATUAN[it.satuan] || '';
      var nama = it.nama_item + (it.satuan === 'METER' ? ' (' + num(it.panjang) + ' x ' + num(it.lebar) + ' m)' : '');
      if (i > 0) L.push('');
      L.push(nama + '📝 ' + num(it.qty) + ' ' + u + ' x ' + rupiah(it.harga_satuan) + '/' + u + ' = ' + rupiah(it.subtotal));
    });
    L.push('=========================');
    if (Number(o.diskon_rp) > 0) {
      L.push('Subtotal  ' + rupiah(o.subtotal));
      L.push('Diskon member ' + num(o.diskon_persen) + '%  ' + rupiah(-o.diskon_rp));
    }
    L.push('*Total  ' + rupiah(o.total) + '*');
    L.push('=========================');
    L.push('Sisa Tagihan  ' + rupiah(lunas ? 0 : o.total));
    if (lunas) L.push('Status  LUNAS' + (o.metode_bayar ? ' (' + o.metode_bayar + ')' : ''));
    var info = String(s.info_pembayaran || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (s.footer_nota || (!lunas && info.length)) L.push('');
    if (s.footer_nota) L.push(String(s.footer_nota).trim());
    if (!lunas && info.length) { L.push('Pembayaran'); L = L.concat(info); }
    return L.join('\n');
  }

  /**
   * c: {nama_usaha, cabang, nama, no_nota, total, status_bayar, hari_terlambat, struk}
   * DITERIMA/SELESAI/DIAMBIL: satu kalimat status lalu struk digital. PROSES/PENGINGAT: pesan pendek.
   */
  function buildWaMessage(event, c) {
    var sapa = 'Halo ' + c.nama + ', ';
    switch (event) {
      case 'DITERIMA': return withStruk(c, sapa + 'cucian Anda sudah kami terima.');
      case 'SELESAI': return withStruk(c, sapa + 'cucian Anda sudah selesai dan siap diambil.');
      case 'DIAMBIL': return withStruk(c, sapa + 'cucian Anda sudah diambil. Terima kasih telah menggunakan layanan kami.');
      case 'PROSES':
      case 'PENGINGAT':
        break;
      default:
        throw new Error('Event tidak dikenal: ' + event);
    }
    var head = '*' + c.nama_usaha + ' - ' + c.cabang + '*\n' + 'Halo ' + c.nama + ',\n\n';
    var nota = 'No. Nota: ' + c.no_nota;
    if (event === 'PROSES') return head + 'Cucian Anda sedang kami proses.\n' + nota;
    return head + 'Cucian Anda sudah selesai sejak ' + c.hari_terlambat + ' hari yang lalu dan belum diambil. ' +
      'Mohon segera diambil ya.\n' + nota + '\n' + totalLine(c);
  }

  function totalLine(c) {
    return 'Total: ' + rupiah(c.total) + ' (' + (c.status_bayar === 'LUNAS' ? 'Lunas' : 'Belum lunas') + ')';
  }

  function withStruk(c, kalimat) {
    return kalimat + '\n\n' + (c.struk || 'No. Nota: ' + c.no_nota + '\n' + totalLine(c));
  }

  function waUrl(noWa, text) {
    return 'https://wa.me/' + noWa + '?text=' + encodeURIComponent(text);
  }

  /** Link WA untuk satu order. full = {order, items, customer, branch, kasir}; settings dari bootstrap. */
  function waOrderUrl(full, event, settings) {
    var o = full.order, c = full.customer || {};
    var text = buildWaMessage(event, {
      nama_usaha: (settings || {}).nama_usaha || '', cabang: (full.branch || {}).nama || '', nama: c.nama,
      no_nota: o.no_nota, total: o.total, status_bayar: o.status_bayar,
      struk: receiptWa({ settings: settings, branch: full.branch, kasir: full.kasir, customer: c, order: o, items: full.items })
    });
    return waUrl(c.no_wa, text);
  }

  root.buildWaMessage = buildWaMessage;
  root.receiptWa = receiptWa;
  root.waUrl = waUrl;
  root.waOrderUrl = waOrderUrl;
  if (typeof module !== 'undefined') {
    module.exports = { buildWaMessage: buildWaMessage, receiptWa: receiptWa, waUrl: waUrl, waOrderUrl: waOrderUrl };
  }
})(typeof window !== 'undefined' ? window : this);
