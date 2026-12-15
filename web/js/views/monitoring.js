document.addEventListener('alpine:init', () => {
  Alpine.data('monitoringView', () => ({
    rows: [], branch: '',
    init() {
      this.$watch('$store.app.route', r => { if (r === 'monitoring') this.load(); });
      if (this.$store.app.route === 'monitoring') this.load();
    },
    async load() {
      try { this.rows = await api('overdue', { branch_id: this.branch }); } catch (e) { this.$store.app.fail(e); }
    },
    openOrder(o) {
      this.$store.app.go('orders');
      this.$nextTick(() => window.dispatchEvent(new CustomEvent('open-order', { detail: o })));
    }
  }));

  Alpine.data('dashboardView', () => ({
    branch: '', from: '', to: '', d: null,
    init() {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      this.to = today; this.from = today.slice(0, 8) + '01';
      this.$watch('$store.app.route', r => { if (r === 'dashboard') this.load(); });
      if (this.$store.app.route === 'dashboard') this.load();
    },
    async load() {
      try { this.d = await api('dashboard', { branch_id: this.branch, from: this.from, to: this.to }); }
      catch (e) { this.$store.app.fail(e); }
    },
    get maxOmzet() { return this.d ? Math.max(1, ...this.d.harian.map(h => h.omzet)) : 1; },
    short(n) {
      if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'jt';
      if (n >= 1e3) return Math.round(n / 1e3) + 'rb';
      return String(n);
    }
  }));
});
