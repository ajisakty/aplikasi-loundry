document.addEventListener('alpine:init', () => {
  Alpine.data('loginView', () => ({
    username: '', password: '', error: '',
    async submit() {
      this.error = '';
      try {
        const r = await api('login', { username: this.username, password: this.password });
        this.$store.app.setSession(r.token, r.user);
        this.password = '';
      } catch (e) { this.error = e.message; }
    }
  }));

  Alpine.data('passwordView', () => ({
    open: false, old_password: '', new_password: '',
    async submit() {
      try {
        await api('changePassword', { old_password: this.old_password, new_password: this.new_password });
        this.open = false; this.old_password = ''; this.new_password = '';
        this.$store.app.toast('Password berhasil diganti');
      } catch (e) { this.$store.app.fail(e); }
    }
  }));
});
