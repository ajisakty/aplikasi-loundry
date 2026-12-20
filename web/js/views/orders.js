document.addEventListener('alpine:init', () => {
  const NEXT = { DITERIMA: 'PROSES', PROSES: 'SELESAI', SELESAI: 'DIAMBIL' };
  const LABEL = { DITERIMA: 'Diterima', PROSES: 'Proses', SELESAI: 'Selesai', DIAMBIL: 'Diambil' };

  Alpine.data('ordersView', () => ({
    status: '', q: '', branch: '', rows: [], detail: null, metode: '', justUpdated: false, _t: null,
    ed: null, _ct: null,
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
    // ---- Hapus & edit order (owner) ----
    async remove() {
      const o = this.detail.order;
      if (!confirm('Hapus order ' + o.no_nota + ' (' + this.detail.customer.nama + ')?\nData tidak bisa dikembalikan.')) return;
      try {
        await api('deleteOrder', { order_id: o.order_id });
        this.detail = null;
        this.s.toast('Order ' + o.no_nota + ' dihapus');
        this.load();
      } catch (e) { this.s.fail(e); }
    },
    startEdit() {
      const d = this.detail;
      const master = id => this.s.data.items.find(x => x.item_id === id);
      this.ed = {
        order_id: d.order.order_id, no_nota: d.order.no_nota, layananAwal: d.order.layanan,
        customerAwal: d.order.customer_id, diskonAwal: Number(d.order.diskon_persen) || 0,
        customer: d.customer, layanan: d.order.layanan, catatan: d.order.catatan || '',
        q: '', results: [], add: '',
        lines: d.items.map(i => ({
          key: i.order_item_id, prev: i,
          item: master(i.item_id) || { item_id: i.item_id, nama: i.nama_item, satuan: i.satuan },
          qty: i.satuan === 'METER' ? '' : String(i.qty).replace('.', ','),
          panjang: i.satuan === 'METER' ? String(i.panjang).replace('.', ',') : '',
          lebar: i.satuan === 'METER' ? String(i.lebar).replace('.', ',') : ''
        }))
      };
    },
    edTyped() { clearTimeout(this._ct); this._ct = setTimeout(() => this.edFind(), 300); },
    async edFind() {
      if (!this.ed.q.trim()) { this.ed.results = []; return; }
      try { this.ed.results = await api('searchCustomers', { q: this.ed.q }); } catch (e) { this.s.fail(e); }
    },
    edPick(c) { this.ed.customer = c; this.ed.q = ''; this.ed.results = []; },
    edItems() { return this.s.data.items.filter(i => i.aktif === true || String(i.aktif).toUpperCase() === 'TRUE'); },
    edAdd() {
      const it = this.s.data.items.find(x => x.item_id === this.ed.add);
      if (it) this.ed.lines.push({ key: Date.now() + Math.random(), prev: null, item: it, qty: '', panjang: '', lebar: '' });
      this.ed.add = '';
    },
    /** Harga sama seperti server: harga lama dipertahankan bila layanan tidak berubah. */
    edHarga(l) {
      if (!this.ed) return 0;
      const prev = this.ed.lines.find(x => x.prev && x.prev.item_id === l.item.item_id);
      const master = this.s.data.items.find(x => x.item_id === l.item.item_id);
      if (prev && (this.ed.layanan === this.ed.layananAwal || !master)) return Number(prev.prev.harga_satuan);
      return Number(this.ed.layanan === 'EXPRESS' ? l.item.harga_express : l.item.harga_standar) || 0;
    },
    edQty(l) {
      if (l.item.satuan === 'METER') { const p = this.s.num(l.panjang), w = this.s.num(l.lebar); return p > 0 && w > 0 ? Math.round(p * w * 100) / 100 : 0; }
      const q = this.s.num(l.qty); return q > 0 ? q : 0;
    },
    edLine(l) { return Math.round(this.edQty(l) * this.edHarga(l)); },
    get edSubtotal() { return this.ed ? this.ed.lines.reduce((a, l) => a + this.edLine(l), 0) : 0; },
    get edPersen() {
      const e = this.ed; if (!e) return 0;
      if (e.customer.customer_id === e.customerAwal) return e.diskonAwal;
      return e.customer.is_member ? Number(this.s.data.settings.diskon_member_persen) || 0 : 0;
    },
    get edDiskon() { return Math.round(this.edSubtotal * this.edPersen / 100); },
    get edValid() { return this.ed && this.ed.customer && this.ed.lines.length && this.ed.lines.every(l => this.edQty(l) > 0); },
    async saveEdit() {
      const e = this.ed;
      try {
        await api('editOrder', {
          order_id: e.order_id, customer_id: e.customer.customer_id, layanan: e.layanan, catatan: e.catatan,
          lines: e.lines.map(l => ({ item_id: l.item.item_id, qty: l.qty, panjang: l.panjang, lebar: l.lebar }))
        });
        this.ed = null;
        this.s.toast('Order ' + e.no_nota + ' diperbarui');
        await this.open({ order_id: e.order_id });
        this.load();
      } catch (err) { this.s.fail(err); }
    },
    unit(it) { return { KG: 'kg', METER: 'm²', PCS: 'pcs' }[it.satuan]; },
    itemText(i) {
      const n = v => String(v).replace('.', ',');
      if (i.satuan === 'METER') return n(i.panjang) + ' × ' + n(i.lebar) + ' m = ' + n(i.qty) + ' m²';
      return n(i.qty) + (i.satuan === 'KG' ? ' kg' : ' pcs');
    }
  }));
});
