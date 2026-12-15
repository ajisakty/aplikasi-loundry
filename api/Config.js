/** Konstanta aplikasi. [pure] */
var TZ = 'Asia/Jakarta';
var ROLES = { OWNER: 'OWNER', KASIR: 'KASIR' };
var STATUS = ['DITERIMA', 'PROSES', 'SELESAI', 'DIAMBIL'];
var SATUAN = ['KG', 'METER', 'PCS'];
var LAYANAN = ['STANDAR', 'EXPRESS'];
var STATUS_BAYAR = { LUNAS: 'LUNAS', BELUM: 'BELUM' };
var METODE = ['TUNAI', 'TRANSFER', 'QRIS'];

var SHEETS = {
  Settings: ['key', 'value'],
  Branches: ['branch_id', 'nama', 'alamat', 'telp', 'kode_nota', 'lebar_struk', 'aktif'],
  Users: ['user_id', 'username', 'password_hash', 'salt', 'nama', 'role', 'branch_id', 'aktif'],
  Categories: ['category_id', 'nama', 'aktif'],
  Items: ['item_id', 'category_id', 'nama', 'satuan', 'harga_standar', 'harga_express',
    'est_hari_standar', 'est_hari_express', 'aktif'],
  Customers: ['customer_id', 'nama', 'no_wa', 'alamat', 'is_member', 'created_branch_id', 'created_at'],
  Orders: ['order_id', 'no_nota', 'branch_id', 'customer_id', 'kasir_id', 'layanan', 'tgl_masuk',
    'estimasi_selesai', 'subtotal', 'diskon_persen', 'diskon_rp', 'total', 'status', 'tgl_selesai',
    'tgl_diambil', 'status_bayar', 'metode_bayar', 'tgl_bayar', 'catatan', 'pdf_url'],
  OrderItems: ['order_item_id', 'order_id', 'item_id', 'nama_item', 'satuan', 'qty', 'panjang', 'lebar',
    'harga_satuan', 'subtotal'],
  StatusLog: ['log_id', 'order_id', 'status', 'user_id', 'waktu']
};

/** Kolom yang diformat teks di Sheets. */
var TEXT_COLS = ['username', 'password_hash', 'salt', 'telp', 'kode_nota', 'no_wa', 'no_nota', 'value',
  'nama', 'alamat', 'catatan', 'nama_item',
  'tgl_masuk', 'estimasi_selesai', 'tgl_selesai', 'tgl_diambil', 'tgl_bayar', 'waktu', 'created_at'];

var DEFAULT_SETTINGS = {
  nama_usaha: 'Laundry Kami',
  alamat_pusat: '',
  batas_hari_terlambat: 7,
  diskon_member_persen: 10,
  footer_nota: 'Terima kasih. Cucian tidak diambil > 30 hari di luar tanggung jawab kami.',
  drive_folder_id: ''
};

if (typeof module !== 'undefined') {
  module.exports = { TEXT_COLS, TZ, ROLES, STATUS, SATUAN, LAYANAN, STATUS_BAYAR, METODE, SHEETS, DEFAULT_SETTINGS };
}
