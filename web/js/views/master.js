document.addEventListener('alpine:init', () => {
  const blank = {
    branches: () => ({ nama: '', alamat: '', telp: '', kode_nota: '', lebar_struk: 58, aktif: true }),
    users: () => ({ username: '', nama: '', role: 'KASIR', branch_id: '', password: '', aktif: true }),
    categories: () => ({ nama: '', aktif: true }),
    items: () => ({ category_id: '', nama: '', satuan: 'KG', harga_standar: '', harga_express: '', est_hari_standar: 3, est_hari_express: 1, aktif: true })
  };
  const action = { branches: 'saveBranch', users: 'saveUser', categories: 'saveCategory', items: 'saveItem' };
  const delAction = { branches: 'deleteBranch', users: 'deleteUser', categories: 'deleteCategory', items: 'deleteItem' };
  const label = { branches: 'cabang', users: 'user', categories: 'kategori', items: 'barang' };

  Alpine.data('masterView', () => ({
    tab: 'items', users: [], form: null, settings: {},
    get store() { return this.$store.app; },
    async init() {
      this.settings = { ...this.store.data.settings };
      this.$watch('$store.app.route', r => { if (r === 'master') this.refresh(); });
      if (this.store.route === 'master') this.refresh();
    },
    async refresh() {
      try {
        await this.store.reload();
        this.settings = { ...this.store.data.settings };
        this.users = await api('listUsers');
      } catch (e) { this.store.fail(e); }
    },
    idKey() { return { items: 'item_id', categories: 'category_id', branches: 'branch_id', users: 'user_id' }[this.tab]; },
    list() { return this.tab === 'users' ? this.users : this.store.data[this.tab] || []; },
    catName(id) { const c = this.store.data.categories.find(x => x.category_id === id); return c ? c.nama : '-'; },
    add() { this.form = blank[this.tab](); },
    edit(row) { this.form = { ...row, password: '' }; },
    async save() {
      try {
        await api(action[this.tab], this.form);
        this.form = null;
        this.store.toast('Tersimpan');
        await this.refresh();
      } catch (e) { this.store.fail(e); }
    },
    async remove() {
      const key = this.idKey();
      if (!confirm('Hapus ' + label[this.tab] + ' "' + this.form.nama + '"?\nData tidak bisa dikembalikan.')) return;
      try {
        await api(delAction[this.tab], { [key]: this.form[key] });
        this.form = null;
        this.store.toast('Dihapus');
        await this.refresh();
      } catch (e) { this.store.fail(e); }
    },
    async saveSettings() {
      try {
        this.store.data.settings = await api('saveSettings', this.settings);
        this.store.toast('Setting tersimpan');
      } catch (e) { this.store.fail(e); }
    },
    aktif(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
  }));
});
