/**
 * Struk HTML untuk cetak lewat browser (komputer).
 * Invoice PDF (web/js/invoice-pdf.js) dan pesan WhatsApp (web/js/wa.js) dibuat di browser, tanpa Google Drive.
 */

function apiReceiptHtml(token, p) {
  var full = orderFull_(requireUser_(token), p.order_id);
  return renderReceipt({ settings: getSettings(), branch: full.branch, kasir: full.kasir,
    customer: full.customer, order: full.order, items: full.items });
}
