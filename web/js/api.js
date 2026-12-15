/** Panggil Apps Script API. text/plain menghindari preflight CORS. */
async function api(action, payload) {
  const url = window.API_URL || '';
  if (url !== '/api' && !/^https:\/\/script\.google\.com\//.test(url)) throw new Error('API_URL belum diatur di js/config.js');
  const store = Alpine.store('app');
  store.busy++;
  try {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: store.token, payload: payload || {} })
      });
    } catch (e) {
      throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet.');
    }
    let j;
    try {
      j = await res.json();
    } catch (e) {
      throw new Error('Respons server tidak valid. Periksa URL & akses deployment Apps Script (Who has access: Anyone).');
    }
    if (!j.ok) {
      if (/Sesi habis/.test(j.error)) store.logout(true);
      throw new Error(j.error);
    }
    return j.data;
  } finally {
    store.busy--;
  }
}
