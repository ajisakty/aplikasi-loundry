/** Struk HTML, PDF di Drive, dan link WhatsApp. */

function receiptHtml_(full) {
  return renderReceipt({ settings: getSettings(), branch: full.branch, kasir: full.kasir,
    customer: full.customer, order: full.order, items: full.items });
}

function apiReceiptHtml(token, p) {
  return receiptHtml_(orderFull_(requireUser_(token), p.order_id));
}

function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function ensurePdf_(full) {
  if (full.order.pdf_url) return full.order.pdf_url;
  var s = getSettings();
  var base = s.drive_folder_id ? DriveApp.getFolderById(s.drive_folder_id) : childFolder_(DriveApp.getRootFolder(), 'Nota Laundry');
  var folder = childFolder_(base, dateIso(new Date(full.order.tgl_masuk)).slice(0, 7));
  var blob = HtmlService.createHtmlOutput(receiptHtml_(full)).getAs('application/pdf').setName(full.order.no_nota + '.pdf');
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var url = file.getUrl();
  dbUpdate('Orders', full.order.order_id, { pdf_url: url });
  full.order.pdf_url = url;
  return url;
}

function apiCreatePdf(token, p) {
  return ensurePdf_(orderFull_(requireUser_(token), p.order_id));
}

/** Link wa.me berisi pesan sesuai event (+ link PDF bila berhasil dibuat). */
function apiWaLink(token, p) {
  var full = orderFull_(requireUser_(token), p.order_id);
  var o = full.order;
  var ctx = {
    nama_usaha: getSettings().nama_usaha, cabang: full.branch.nama, no_nota: o.no_nota,
    nama: full.customer.nama, total: o.total, status_bayar: o.status_bayar,
    estimasi_selesai: dateId(o.estimasi_selesai),
    hari_terlambat: o.tgl_selesai ? daysSince(o.tgl_selesai, new Date()) : 0
  };
  buildWaMessage(p.event, ctx); // validasi event sebelum membuat PDF
  try { ctx.pdf_url = ensurePdf_(full); } catch (e) { ctx.pdf_url = ''; }
  return waLink(full.customer.no_wa, buildWaMessage(p.event, ctx));
}
