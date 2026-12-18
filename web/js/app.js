/** Store global aplikasi. */
document.addEventListener('alpine:init', () => {
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  Alpine.store('app', {
    token: read('token'),
    user: JSON.parse(read('user') || 'null'),
    route: read('route') || 'order',
    busy: 0,
    toastMsg: '', toastErr: false, _t: null,
    data: { settings: {}, branches: [], categories: [], items: [] },

    get isOwner() { return this.user && this.user.role === 'OWNER'; },
    branchName(id) { const b = this.data.branches.find(x => x.branch_id === id); return b ? b.nama : '-'; },

    setSession(token, user) {
      this.token = token; this.user = user;
      write('token', token); write('user', JSON.stringify(user));
      this.reload();
    },
    async logout(expired) {
      if (!expired && this.token) { try { await api('logout'); } catch (e) {} }
      this.token = null; this.user = null;
      write('token', null); write('user', null);
      if (expired) this.toast('Sesi habis, silakan login ulang', true);
    },
    go(r) { this.route = r; write('route', r); window.scrollTo(0, 0); },
    toast(msg, err) {
      this.toastMsg = msg; this.toastErr = !!err;
      clearTimeout(this._t); this._t = setTimeout(() => (this.toastMsg = ''), 3500);
    },
    fail(e) { this.toast(e && e.message ? e.message : String(e), true); },
    async reload() {
      try { this.data = await api('bootstrap'); } catch (e) { this.fail(e); }
    },
    // Buka tab dulu (sinkron, agar tidak diblokir popup blocker), isi setelah API selesai.
    async _openWith(fn) {
      const w = window.open('', '_blank');
      try {
        await fn(w);
      } catch (e) {
        if (w) w.close();
        this.fail(e);
      }
    },
    // Android: kirim struk ESC/POS ke RawBT -> printer thermal Bluetooth (dialog cetak browser tidak melihat printer Bluetooth).
    isAndroid: /Android/i.test(navigator.userAgent),
    btPrintUrl(full) {
      return rawbtUrl({ settings: this.data.settings, branch: full.branch, kasir: full.kasir,
        customer: full.customer, order: full.order, items: full.items });
    },
    printReceipt(orderId) {
      return this._openWith(async w => {
        const html = await api('receiptHtml', { order_id: orderId });
        const auto = '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>';
        if (!w) throw new Error('Izinkan pop-up untuk mencetak');
        w.document.open(); w.document.write(html.replace('</body>', auto + '</body>')); w.document.close();
      });
    },
    /** Invoice PDF A4 dibuat di browser lalu diunduh (tanpa Google Drive). full = {order, items, customer, branch, kasir}. */
    async downloadPdf(full) {
      this.busy++;
      try {
        await downloadInvoice({ settings: this.data.settings, branch: full.branch, kasir: full.kasir,
          customer: full.customer, order: full.order, items: full.items });
      } catch (e) { this.fail(e); }
      finally { this.busy--; }
    },
    // Link WhatsApp disusun langsung di browser; ditampilkan sebagai <a href> agar ketukan membuka aplikasi WhatsApp.
    waOrderUrl(full, event) { return waOrderUrl(full, event, this.data.settings); },
    waReminderUrl(r) {
      const o = r.order;
      return waUrl(o.customer_wa, buildWaMessage('PENGINGAT', {
        nama_usaha: this.data.settings.nama_usaha || '', cabang: o.branch_nama, nama: o.customer_nama,
        no_nota: o.no_nota, total: o.total, status_bayar: o.status_bayar, hari_terlambat: r.hari_terlambat
      }));
    },
    num(v) { const n = Number(String(v ?? '').trim().replace(',', '.')); return String(v ?? '').trim() === '' ? NaN : n; },
    rupiah(n) { return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); },
    tanggal(iso) {
      if (!iso) return '-';
      return new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    },
    tgl(iso) {
      if (!iso) return '-';
      return new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' });
    }
  });

  if (Alpine.store('app').token) Alpine.store('app').reload();
});
