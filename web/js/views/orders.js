document.addEventListener('alpine:init', () => {
  const NEXT = { DITERIMA: 'PROSES', PROSES: 'SELESAI', SELESAI: 'DIAMBIL' };
  const LABEL = { DITERIMA: 'Diterima', PROSES: 'Proses', SELESAI: 'Selesai', DIAMBIL: 'Diambil' };

  Alpine.data('ordersView', () => ({
    status: '', q: '', branch: '', rows: [], detail: null, metode: '', justUpdated: false, _t: null,
    LABEL,
    get s() { return this.$store.app; },
    init() {
      this.$watch('$store.app.route', r => { if (r === 'orders') this.load(); });
      window.addEventListener('open-order', e => this.open(e.detail));
      if (this.s.route === 'orders') this.load();
    },
    typed() { clearTimeout(this._t); this._t = setTimeout(() => this.load(), 350); },
    async load() {
      try { this.rows = await api('listOrders', { status: this.status, q: this.q, branch_id: this.branch }); }
      catch (e) { this.s.fail(e); }
    },
    async open(o) {
      try {
        this.detail = await api('getOrder', { order_id: o.order_id });
        this.metode = ''; this.justUpdated = false;
      } catch (e) { this.s.fail(e); }
    },
    next(o) { return NEXT[o.status]; },
    needsPay() { const o = this.detail.order; return this.next(o) === 'DIAMBIL' && o.status_bayar !== 'LUNAS'; },
    async advance() {
      const o = this.detail.order;
      const to = this.next(o);
      if (to === 'DIAMBIL' && o.status_bayar !== 'LUNAS' && !this.metode) return this.s.toast('Pilih metode bayar dulu', true);
      try {
        const r = await api('updateStatus', { order_id: o.order_id, to_status: to, payment: this.metode ? { metode_bayar: this.metode } : null });
        this.detail.order = r.order;
        this.justUpdated = true;
        this.s.toast('Status: ' + LABEL[to] + '. Kirim WA ke pelanggan?');
        this.load();
      } catch (e) { this.s.fail(e); }
    },
    async pay() {
      if (!this.metode) return this.s.toast('Pilih metode bayar dulu', true);
      try {
        this.detail.order = await api('payOrder', { order_id: this.detail.order.order_id, metode_bayar: this.metode });
        this.s.toast('Pembayaran tercatat');
        this.load();
      } catch (e) { this.s.fail(e); }
    },
    itemText(i) {
      const n = v => String(v).replace('.', ',');
      if (i.satuan === 'METER') return n(i.panjang) + ' × ' + n(i.lebar) + ' m = ' + n(i.qty) + ' m²';
      return n(i.qty) + (i.satuan === 'KG' ? ' kg' : ' pcs');
    }
  }));
});
