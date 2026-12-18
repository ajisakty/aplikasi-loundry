/**
 * Invoice PDF A4 (desain: kop abu-abu + chevron putih, tabel KETERANGAN/HARGA/JML/TOTAL, TERIMAKASIH).
 * Dibuat di browser dengan jsPDF (web/vendor) lalu langsung diunduh — tanpa server / Google Drive.
 * data = {settings, branch, kasir, customer, order, items}.
 */
(function (root) {
  var MIN_ROWS = 4;

  function rupiah(n) {
    var v = Math.round(Number(n) || 0);
    return (v < 0 ? '- ' : '') + 'Rp ' + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function num(n) {
    var v = Math.round(Number(n) * 100) / 100;
    var p = String(Math.abs(v)).split('.');
    return (v < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : '');
  }

  function longDate(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** 628123... -> 08123... */
  function phone(wa) {
    var s = String(wa || '');
    if (!s) return '';
    return s.indexOf('62') === 0 ? '0' + s.slice(2) : '+' + s;
  }

  /** Isi invoice (tanpa menggambar) — dites di Node. */
  function invoiceLayout(data) {
    var s = data.settings || {}, b = data.branch || {}, o = data.order, c = data.customer || {};
    var rows = (data.items || []).map(function (it) {
      var ket = String(it.nama_item || '').toUpperCase();
      var jml;
      if (it.satuan === 'METER') { ket += ' (' + num(it.panjang) + ' x ' + num(it.lebar) + ' m)'; jml = num(it.qty) + ' m²'; }
      else jml = num(it.qty) + (it.satuan === 'KG' ? ' kg' : ' pcs');
      return { ket: ket, harga: rupiah(it.harga_satuan), jml: jml, total: rupiah(it.subtotal) };
    });
    while (rows.length < MIN_ROWS) rows.push({ ket: '', harga: '', jml: '', total: '' });

    var totals = [];
    if (Number(o.diskon_rp) > 0) {
      totals.push({ label: 'SUBTOTAL :', value: rupiah(o.subtotal) });
      totals.push({ label: 'DISKON MEMBER ' + num(o.diskon_persen) + '% :', value: rupiah(-o.diskon_rp) });
    }
    totals.push({ label: 'TOTAL :', value: rupiah(o.total), bold: true });

    var pembayaran = o.status_bayar === 'LUNAS'
      ? ['Status : LUNAS' + (o.metode_bayar ? ' (' + o.metode_bayar + ')' : '')]
      : String(s.info_pembayaran || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);

    var kontak = [b.alamat, b.telp ? 'Telp ' + b.telp : ''].filter(Boolean).join(' · ');
    return {
      usaha: String(s.nama_usaha || '').toUpperCase(),
      cabang: [b.nama, kontak].filter(Boolean),
      kepada: [c.nama, phone(c.no_wa)].filter(Boolean),
      tanggal: longDate(o.tgl_masuk),
      no_nota: o.no_nota,
      rows: rows,
      totals: totals,
      pembayaran: pembayaran,
      fileName: String(o.no_nota || 'invoice') + '.pdf'
    };
  }

  // ---- Gambar (ukuran mm, diukur dari contoh A4) ----
  var L = 21, R = 189, PAGE_BOTTOM = 285;
  var GREY = [220, 219, 217];
  var COL_HARGA = 107, COL_JML = 140, KET_W = 70;
  var PITCH = 14.1;

  function fit(doc, text, maxW) {
    if (doc.getTextWidth(text) <= maxW) return text;
    while (text.length > 1 && doc.getTextWidth(text + '...') > maxW) text = text.slice(0, -1);
    return text + '...';
  }

  function header(doc, lay) {
    doc.setFillColor(GREY[0], GREY[1], GREY[2]);
    doc.rect(0, 16, 210, 55, 'F');
    // Chevron putih "<"
    doc.setFillColor(255, 255, 255);
    doc.lines([[9.1, 0], [-15.9, 27.6], [15.9, 27.6], [-9.1, 0], [-15.5, -27.6], [15.5, -27.6]], 128.4, 16, [1, 1], 'F', true);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(44);
    doc.text('INVOICE', L, 45);
    doc.setFont('helvetica', 'normal');
    var size = 25;
    doc.setFontSize(size);
    while (size > 12 && doc.getTextWidth(lay.usaha) > 87) doc.setFontSize(--size);
    doc.text(fit(doc, lay.usaha, 87), L, 55.5);
    doc.setFontSize(9.5);
    lay.cabang.forEach(function (t, i) { doc.text(fit(doc, t, 87), L, 62 + i * 4.3); });
  }

  function tableHead(doc, y) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    doc.text('KETERANGAN', L, y);
    doc.text('HARGA', COL_HARGA, y, { align: 'center' });
    doc.text('JML', COL_JML, y, { align: 'center' });
    doc.text('TOTAL', R, y, { align: 'right' });
    doc.setLineWidth(1.4); doc.line(L, y + 4.5, R, y + 4.5);
    return y + 4.5;
  }

  function drawRow(doc, r, top) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(12);
    var ket = doc.splitTextToSize(r.ket, KET_W);
    if (ket.length > 1) {
      doc.setFontSize(10.5);
      ket = doc.splitTextToSize(r.ket, KET_W);
      if (ket.length > 2) ket = [ket[0], fit(doc, ket.slice(1).join(' '), KET_W)];
      doc.text(ket[0], L, top + 6.3); doc.text(ket[1], L, top + 10.8);
      doc.setFontSize(12);
    } else {
      doc.text(ket[0] || '', L, top + 9);
    }
    doc.text(r.harga, COL_HARGA, top + 9, { align: 'center' });
    doc.text(r.jml, COL_JML, top + 9, { align: 'center' });
    doc.text(r.total, R, top + 9, { align: 'right' });
  }

  function drawInvoice(doc, lay) {
    header(doc, lay);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('KEPADA :', L, 87.5);
    doc.text('TANGGAL :', R, 87.5, { align: 'right' });
    doc.text('NO. NOTA :', R, 104, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    lay.kepada.forEach(function (t, i) { doc.text(fit(doc, t, 95), L, 93.2 + i * 5.4); });
    doc.text(lay.tanggal, R, 93.2, { align: 'right' });
    doc.text(lay.no_nota, R, 109.4, { align: 'right' });

    var y = tableHead(doc, 120);
    var newPage = function () {
      doc.addPage();
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text('INVOICE ' + lay.no_nota + ' (lanjutan)', L, 15);
      doc.setFontSize(12);
    };
    lay.rows.forEach(function (r, i) {
      if (y + PITCH > PAGE_BOTTOM) {
        doc.setLineWidth(1.4); doc.line(L, y, R, y); // tutup tabel di halaman ini
        newPage();
        y = tableHead(doc, 28);
      } else if (i > 0) {
        doc.setLineWidth(0.3); doc.line(L, y, R, y);
      }
      drawRow(doc, r, y);
      y += PITCH;
    });
    doc.setLineWidth(1.4); doc.line(L, y, R, y);

    // Total tepat di bawah tabel (pindah halaman hanya bila tidak muat).
    var totalsH = 14 + (lay.totals.length - 1) * 7;
    if (y + totalsH + 4 > PAGE_BOTTOM) { newPage(); y = 20; }
    var ty = y + 14;
    lay.totals.forEach(function (t, i) {
      doc.setFont('helvetica', t.bold ? 'bold' : 'normal');
      doc.text(t.label, 154, ty + i * 7, { align: 'right' });
      doc.text(t.value, R, ty + i * 7, { align: 'right' });
    });
    // Pembayaran + TERIMAKASIH: seperti contoh di bagian bawah (TERIMAKASIH ±272 mm);
    // bila tidak muat, pindah ke halaman baru di bagian atas.
    var pembH = lay.pembayaran.length ? 9.3 + lay.pembayaran.length * 6.8 : 0;
    var py = Math.max(y + totalsH + 14, 264.3 - pembH);
    if (py + pembH + 8.4 > PAGE_BOTTOM) { newPage(); py = 30; }
    if (lay.pembayaran.length) {
      doc.setFont('helvetica', 'normal');
      doc.text('PEMBAYARAN :', L, py);
      lay.pembayaran.forEach(function (t, i) { doc.text(fit(doc, t, R - L), L, py + 9.3 + i * 6.8); });
    }
    doc.setFontSize(29);
    var word = 'TERIMAKASIH', cs = 6.2;
    var w = doc.getTextWidth(word) + cs * (word.length - 1);
    doc.text(word, (210 - w) / 2, py + pembH + 8.4, { charSpace: cs });
    return doc;
  }

  function buildInvoiceDoc(JsPDF, data) {
    var lay = invoiceLayout(data);
    var doc = new JsPDF({ unit: 'mm', format: 'a4' });
    doc.setProperties({ title: 'Invoice ' + lay.no_nota });
    return drawInvoice(doc, lay);
  }

  var loading = null;
  function loadJsPdf() {
    if (root.jspdf) return Promise.resolve(root.jspdf.jsPDF);
    loading = loading || new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'vendor/jspdf.umd.min.js';
      s.onload = function () { resolve(root.jspdf.jsPDF); };
      s.onerror = function () { loading = null; reject(new Error('Gagal memuat pembuat PDF. Periksa koneksi internet.')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /** Buat invoice lalu unduh sebagai <no_nota>.pdf. */
  function downloadInvoice(data) {
    return loadJsPdf().then(function (JsPDF) {
      buildInvoiceDoc(JsPDF, data).save(invoiceLayout(data).fileName);
    });
  }

  root.invoiceLayout = invoiceLayout;
  root.buildInvoiceDoc = buildInvoiceDoc;
  root.downloadInvoice = downloadInvoice;
  root.loadJsPdf = loadJsPdf;
  if (typeof module !== 'undefined') module.exports = { invoiceLayout: invoiceLayout, buildInvoiceDoc: buildInvoiceDoc };
})(typeof window !== 'undefined' ? window : this);
