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
    bulan: '', // 'YYYY-MM' atau 'ALL' (semua)

    // ---- Ringkasan bulanan ----
    // API lama (belum di-update) tidak mengirim `bulanan`: bagian ringkasan disembunyikan, sisanya tetap jalan.
    get daftarBulan() { return this.d && this.d.bulanan ? this.d.bulanan.bulan : []; },
    /** 12 bulan terakhir (terbaru dulu) untuk dropdown; bulan pertama dari server hanya pembanding. */
    get pilihanBulan() { return this.daftarBulan.slice(1).reverse(); },
    get grafikBulanan() { return this.daftarBulan.slice(1); },
    get maxBulanan() { return Math.max(1, ...this.grafikBulanan.map(m => m.income)); },
    get ringkas() {
      if (!this.daftarBulan.length) return null;
      return this.bulan === 'ALL' ? this.d.bulanan.semua : this.daftarBulan.find(m => m.bulan === this.bulan);
    },
    get sebelumnya() {
      const i = this.daftarBulan.findIndex(m => m.bulan === this.bulan);
      return i > 0 ? this.daftarBulan[i - 1] : null;
    },
    /** Perbandingan vs bulan lalu: {teks, naik} (naik null = sama), atau null bila tidak ada pembanding. */
    banding(get) {
      const p = this.sebelumnya, c = this.ringkas;
      if (!p || !c) return null;
      const a = get(c), b = get(p);
      if (!b) return a ? { teks: '▲ baru', naik: true } : null;
      const pct = Math.round((a - b) / b * 100);
      if (pct === 0) return { teks: '= sama', naik: null };
      return { teks: (pct > 0 ? '▲ ' : '▼ ') + Math.abs(pct) + '%', naik: pct > 0 };
    },
    /** Warna: hijau bila perubahan baik. naikBaik = false untuk "belum dibayar". */
    warna(b, naikBaik) {
      if (!b || b.naik === null) return 'text-slate-500';
      return b.naik === naikBaik ? 'text-green-700' : 'text-red-600';
    },
    namaBulan(key, pendek) {
      if (key === 'ALL') return 'Semua';
      return new Date(key + '-15T00:00:00Z').toLocaleDateString('id-ID',
        pendek ? { month: 'short', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
    },
    init() {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      this.to = today; this.from = today.slice(0, 8) + '01';
      this.$watch('$store.app.route', r => { if (r === 'dashboard') this.load(); });
      if (this.$store.app.route === 'dashboard') this.load();
    },
    async load() {
      try {
        this.d = await api('dashboard', { branch_id: this.branch, from: this.from, to: this.to });
        // Default: bulan kalender berjalan (bulan terakhir dari server).
        if (this.daftarBulan.length && this.bulan !== 'ALL' && !this.daftarBulan.slice(1).some(m => m.bulan === this.bulan)) {
          this.bulan = this.daftarBulan[this.daftarBulan.length - 1].bulan;
        }
      } catch (e) { this.$store.app.fail(e); }
    },
    get maxOmzet() { return this.d ? Math.max(1, ...this.d.harian.map(h => h.omzet)) : 1; },
    short(n) {
      if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'jt';
      if (n >= 1e3) return Math.round(n / 1e3) + 'rb';
      return String(n);
    }
  }));
});
