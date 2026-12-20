/** Router JSON API untuk frontend GitHub Pages. */

function getActions_() {
  return {
    login: apiLogin,
    logout: apiLogout,
    changePassword: apiChangePassword,
    bootstrap: apiBootstrap,
    listUsers: apiListUsers,
    saveBranch: apiSaveBranch,
    saveUser: apiSaveUser,
    saveCategory: apiSaveCategory,
    saveItem: apiSaveItem,
    saveSettings: apiSaveSettings,
    deleteBranch: apiDeleteBranch,
    deleteUser: apiDeleteUser,
    deleteCategory: apiDeleteCategory,
    deleteItem: apiDeleteItem,
    searchCustomers: apiSearchCustomers,
    saveCustomer: apiSaveCustomer,
    deleteCustomer: apiDeleteCustomer,
    createOrder: apiCreateOrder,
    getOrder: apiGetOrder,
    receiptHtml: apiReceiptHtml,
    listOrders: apiListOrders,
    updateStatus: apiUpdateStatus,
    payOrder: apiPayOrder,
    editOrder: apiEditOrder,
    deleteOrder: apiDeleteOrder,
    dashboard: apiDashboard,
    overdue: apiOverdue
  };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    dbReset_();
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var fn = getActions_()[req.action];
    if (!fn || !Object.prototype.hasOwnProperty.call(getActions_(), req.action)) {
      return json_({ ok: false, error: 'Aksi tidak dikenal' });
    }
    return json_({ ok: true, data: fn(req.token || null, req.payload || {}) });
  } catch (err) {
    return json_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doGet() {
  return json_({ ok: true, data: 'laundry-api' });
}
