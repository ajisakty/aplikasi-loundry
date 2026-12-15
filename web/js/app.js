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
    printReceipt(orderId) {
      return this._openWith(async w => {
        const html = await api('receiptHtml', { order_id: orderId });
        const auto = '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>';
        if (!w) throw new Error('Izinkan pop-up untuk mencetak');
        w.document.open(); w.document.write(html.replace('</body>', auto + '</body>')); w.document.close();
      });
    },
    openPdf(orderId) {
      return this._openWith(async w => {
        const url = await api('createPdf', { order_id: orderId });
        if (w) w.location.href = url; else location.href = url;
      });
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

  /**
   * Tombol WhatsApp. Link wa.me diambil dulu dari server, lalu ditampilkan sebagai <a href> biasa:
   * ketukan langsung pada link itulah yang membuat Android membuka aplikasi WhatsApp
   * (bukan halaman wa.me di browser).
   * auto = true: siapkan link saat tombol muncul (1 ketukan); false: ketuk "Siapkan" dulu.
   */
  Alpine.data('waBtn', (orderId, event, auto) => ({
    url: '', loading: false,
    init() { if (auto) this.prep(); },
    async prep() {
      this.loading = true;
      try { this.url = await api('waLink', { order_id: orderId, event }); }
      catch (e) { Alpine.store('app').fail(e); }
      finally { this.loading = false; }
    }
  }));

  if (Alpine.store('app').token) Alpine.store('app').reload();
});
