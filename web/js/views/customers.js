document.addEventListener('alpine:init', () => {
  Alpine.data('customersView', () => ({
    q: '', rows: [], form: null, _t: null,
    init() {
      this.$watch('$store.app.route', r => { if (r === 'customers') this.search(); });
      if (this.$store.app.route === 'customers') this.search();
    },
    typed() { clearTimeout(this._t); this._t = setTimeout(() => this.search(), 350); },
    async search() {
      try { this.rows = await api('searchCustomers', { q: this.q }); } catch (e) { this.$store.app.fail(e); }
    },
    add() { this.form = { nama: '', no_wa: '', alamat: '', is_member: false }; },
    edit(c) { this.form = { ...c, no_wa: '0' + String(c.no_wa).slice(2) }; },
    async remove() {
      if (!confirm('Hapus pelanggan "' + this.form.nama + '"?\nData tidak bisa dikembalikan.')) return;
      try {
        await api('deleteCustomer', { customer_id: this.form.customer_id });
        this.form = null;
        this.$store.app.toast('Pelanggan dihapus');
        this.search();
      } catch (e) { this.$store.app.fail(e); }
    },
    async save() {
      try {
        await api('saveCustomer', this.form);
        this.form = null;
        this.$store.app.toast('Pelanggan tersimpan');
        this.search();
      } catch (e) { this.$store.app.fail(e); }
    }
  }));
});
