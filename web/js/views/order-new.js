document.addEventListener('alpine:init', () => {
  const fresh = () => ({
    customer: null, layanan: 'STANDAR', lines: [], catatan: '',
    bayar_sekarang: false, metode_bayar: '', branch_id: ''
  });

  Alpine.data('orderNewView', () => ({
    ...fresh(),
    q: '', results: [], newCust: null, cat: '', done: null, _t: null,
    get s() { return this.$store.app; },
    init() {
      this.branch_id = this.s.user ? this.s.user.branch_id : '';
    },
    reset() { Object.assign(this, fresh(), { q: '', results: [], done: null, branch_id: this.s.user.branch_id }); },

    // Pelanggan
    typed() { clearTimeout(this._t); this._t = setTimeout(() => this.find(), 300); },
    async find() {
      if (!this.q.trim()) { this.results = []; return; }
      try { this.results = await api('searchCustomers', { q: this.q }); } catch (e) { this.s.fail(e); }
    },
    pick(c) { this.customer = c; this.results = []; this.q = ''; },
    async addCustomer() {
      try {
        this.pick(await api('saveCustomer', this.newCust));
        this.newCust = null;
      } catch (e) {
        // Nomor sudah terdaftar: pilih pelanggan yang ada.
        if (/sudah terdaftar/.test(e.message)) {
          try {
            const found = await api('searchCustomers', { q: this.newCust.no_wa });
            if (found.length) {
              this.pick(found[0]);
              this.newCust = null;
              return this.s.toast('Nomor sudah terdaftar atas nama ' + found[0].nama + ', pelanggan dipilih');
            }
          } catch (e2) { /* tampilkan error awal */ }
        }
        this.s.fail(e);
      }
    },

    // Barang
    items() {
      return this.s.data.items.filter(i => (i.aktif === true || String(i.aktif).toUpperCase() === 'TRUE') && (!this.cat || i.category_id === this.cat));
    },
    harga(it) { return Number(this.layanan === 'EXPRESS' ? it.harga_express : it.harga_standar); },
    addLine(it) { this.lines.push({ key: Date.now() + Math.random(), item: it, qty: '', panjang: '', lebar: '' }); },
    qtyOf(l) {
      if (l.item.satuan === 'METER') { const p = this.s.num(l.panjang), w = this.s.num(l.lebar); return p > 0 && w > 0 ? Math.round(p * w * 100) / 100 : 0; }
      const q = this.s.num(l.qty); return q > 0 ? q : 0;
    },
    lineTotal(l) { return Math.round(this.qtyOf(l) * this.harga(l.item)); },
    get subtotal() { return this.lines.reduce((a, l) => a + this.lineTotal(l), 0); },
    get diskonPersen() { return this.customer && this.customer.is_member ? Number(this.s.data.settings.diskon_member_persen) || 0 : 0; },
    get diskon() { return Math.round(this.subtotal * this.diskonPersen / 100); },
    get total() { return this.subtotal - this.diskon; },
    /** Daftar hal yang belum diisi (ditampilkan di atas tombol Simpan). */
    get missing() {
      const m = [];
      if (!this.customer) m.push('Pilih atau tambah pelanggan (langkah 1)');
      if (!this.lines.length) m.push('Tambahkan minimal satu barang (langkah 2)');
      const kosong = this.lines.filter(l => !(this.qtyOf(l) > 0)).map(l => l.item.nama);
      if (kosong.length) m.push('Isi berat / jumlah / ukuran untuk: ' + kosong.join(', '));
      if (this.bayar_sekarang && !this.metode_bayar) m.push('Pilih metode bayar (Tunai / Transfer / QRIS)');
      return m;
    },
    get valid() { return this.missing.length === 0; },
    /** Data struk order yang baru disimpan (untuk cetak Bluetooth tanpa panggil server lagi). */
    doneReceipt() {
      const d = this.done;
      return { order: d, items: d.items || [], customer: d.customer, kasir: this.s.user ? this.s.user.nama : '-',
        branch: this.s.data.branches.find(b => b.branch_id === d.branch_id) || {} };
    },
    unit(it) { return { KG: 'kg', METER: 'm²', PCS: 'pcs' }[it.satuan]; },

    async submit() {
      try {
        const r = await api('createOrder', {
          branch_id: this.branch_id, customer_id: this.customer.customer_id, layanan: this.layanan,
          lines: this.lines.map(l => ({ item_id: l.item.item_id, qty: l.qty, panjang: l.panjang, lebar: l.lebar })),
          bayar_sekarang: this.bayar_sekarang, metode_bayar: this.metode_bayar, catatan: this.catatan
        });
        this.done = { ...r.order, customer: this.customer, items: r.items };
        window.scrollTo(0, 0);
      } catch (e) { this.s.fail(e); }
    }
  }));
});
