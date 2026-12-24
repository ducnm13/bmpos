import { getApiBaseUrl } from './utils/native.js';

const TOKEN_KEY = 'bm_admin_token';
const REMEMBER_PREF_KEY = 'bm_login_remember';

export function getAdminToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch (_error) {
    return '';
  }
}

/** Người dùng có chọn "Ghi nhớ đăng nhập" lần gần nhất không (mặc định: có). */
export function getRememberLoginPreference() {
  try {
    return localStorage.getItem(REMEMBER_PREF_KEY) !== '0';
  } catch (_error) {
    return true;
  }
}

/**
 * Lưu token đăng nhập.
 * - remember === true: lưu localStorage để duy trì qua lần thoát/mở lại app.
 * - remember === false: chỉ lưu sessionStorage cho phiên hiện tại.
 * - Bỏ trống remember: giữ nguyên kiểu lưu hiện tại (dùng khi backend cấp token mới).
 */
export function setAdminToken(token, remember) {
  try {
    const explicit = typeof remember === 'boolean';
    if (explicit) {
      try {
        localStorage.setItem(REMEMBER_PREF_KEY, remember ? '1' : '0');
      } catch (_error) {
        /* ignore preference storage errors */
      }
    }
    if (!token) {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
      return;
    }
    const persist = explicit ? remember : Boolean(localStorage.getItem(TOKEN_KEY));
    if (persist) {
      localStorage.setItem(TOKEN_KEY, token);
      sessionStorage.removeItem(TOKEN_KEY);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch (_error) {
    /* ignore private mode storage errors */
  }
}

export function clearAdminToken() {
  setAdminToken('');
}

async function parseResponse(response) {
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (_error) {
    data = { error: text };
  }
  if (!response.ok) {
    const message =
      (data && (data.error || (data.responseStatus && data.responseStatus.message))) ||
      `Lỗi máy chủ (HTTP ${response.status}).`;
    const error = new Error(message);
    error.status = response.status;
    error.payload = data;
    throw error;
  }
  return data;
}

async function request(path, { method = 'GET', body, auth = false, signal, cache } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getAdminToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
    ...(cache ? { cache } : {})
  });

  if (response.status === 401 && auth) {
    clearAdminToken();
  }

  return parseResponse(response);
}

async function uploadAdminFile(path, file, method = 'PUT') {
  const token = getAdminToken();
  const headers = {
    Accept: 'application/json',
    'Content-Type': file.type || 'application/octet-stream',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers,
    body: file,
  });
  if (response.status === 401) clearAdminToken();
  return parseResponse(response);
}

export const api = {
  getConfig: () => request('/config'),

  getCatalog: () => request('/catalog'),

  getProductToppings: (productId) =>
    request(`/products/${encodeURIComponent(productId)}/toppings`),

  getTables: () => request('/tables'),

  getCustomerDisplayState: () =>
    request('/customer-display/state', { cache: 'no-store' }),

  pushCustomerDisplayState: (payload) =>
    request('/customer-display/state', { method: 'POST', body: payload }),

  validatePromo: (code, amount) =>
    request(
      `/promo/validate?code=${encodeURIComponent(code)}&amount=${encodeURIComponent(amount)}`
    ),

  checkout: (payload) => request('/orders/checkout', { method: 'POST', body: payload }),

  login: (password, username = '', remember = false) =>
    request('/admin/login', {
      method: 'POST',
      body: {
        password,
        username: username || '',
        remember: Boolean(remember),
      },
    }),

  logout: () => request('/admin/logout', { method: 'POST', auth: true }),

  me: () => request('/admin/me', { auth: true }),

  getUsers: () => request('/admin/users', { auth: true }),

  createUser: (payload) =>
    request('/admin/users', { method: 'POST', body: payload, auth: true }),

  updateUser: (id, payload) =>
    request(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
      auth: true,
    }),

  deleteUser: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: true,
    }),

  updateInvoicePaymentMethod: (id, payload, month = '') =>
    request(
      `/admin/invoices/${encodeURIComponent(id)}/payment-method${
        month ? `?month=${encodeURIComponent(month)}` : ''
      }`,
      { method: 'PATCH', body: payload, auth: true }
    ),

  getPermissions: () => request('/admin/permissions', { auth: true }),

  updateUserPermissions: (id, payload) =>
    request(`/admin/users/${encodeURIComponent(id)}/permissions`, {
      method: 'PUT',
      body: payload,
      auth: true,
    }),

  getSettings: () => request('/admin/settings', { auth: true }),

  saveSettings: (payload) =>
    request('/admin/settings', { method: 'PUT', body: payload, auth: true }),

  getMenuVisibility: () => request('/admin/menu-visibility', { auth: true }),

  saveMenuVisibility: (payload) =>
    request('/admin/menu-visibility', { method: 'PUT', body: payload, auth: true }),

  getMonths: () => request('/admin/months', { auth: true }),

  getAdminTables: () => request('/admin/tables', { auth: true }),

  createTable: (payload) =>
    request('/admin/tables', { method: 'POST', body: payload, auth: true }),

  updateTable: (id, payload) =>
    request(`/admin/tables/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
      auth: true
    }),

  deleteTable: (id) =>
    request(`/admin/tables/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),

  getBank: () => request('/admin/bank', { auth: true }),

  saveBank: (payload) => request('/admin/bank', { method: 'PUT', body: payload, auth: true }),

  getPromos: () => request('/admin/promos', { auth: true }),

  createPromo: (payload) =>
    request('/admin/promos', { method: 'POST', body: payload, auth: true }),

  updatePromo: (id, payload) =>
    request(`/admin/promos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
      auth: true
    }),

  deletePromo: (id) =>
    request(`/admin/promos/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),

  getInventory: () => request('/admin/inventory', { auth: true }),

  saveInventoryItem: (productId, payload) =>
    request(`/admin/inventory/${encodeURIComponent(productId)}`, {
      method: 'PUT',
      body: payload,
      auth: true
    }),

  removeInventoryItem: (productId) =>
    request(`/admin/inventory/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      auth: true
    }),

  getStats: (month, signal) =>
    request(`/admin/stats?month=${encodeURIComponent(month || '')}`, { auth: true, signal }),

  deleteInvoice: (id, month, reason) =>
    request(
      `/admin/invoices/${encodeURIComponent(id)}?month=${encodeURIComponent(month || '')}`,
      { method: 'DELETE', body: reason ? { reason } : undefined, auth: true }
    ),

  restoreInvoice: (id, month) =>
    request(
      `/admin/invoices/${encodeURIComponent(id)}/restore?month=${encodeURIComponent(month || '')}`,
      { method: 'POST', auth: true }
    ),

  purgeInvoice: (id, month) =>
    request(
      `/admin/invoices/${encodeURIComponent(id)}/purge?month=${encodeURIComponent(month || '')}`,
      { method: 'DELETE', auth: true }
    ),

  pushInvoiceKiotViet: (id, month) =>
    request(
      `/admin/invoices/${encodeURIComponent(id)}/kiotviet-sync?month=${encodeURIComponent(month || '')}`,
      { method: 'POST', auth: true }
    ),

  getCustomerDisplayAdmin: () => request('/admin/customer-display', { auth: true }),

  uploadCustomerDisplayImage: (kind, file) =>
    uploadAdminFile(
      `/admin/customer-display/${encodeURIComponent(kind)}/images`,
      file,
      'POST'
    ),

  deleteCustomerDisplayImage: (kind, id) =>
    request(
      `/admin/customer-display/${encodeURIComponent(kind)}/images/${encodeURIComponent(id)}`,
      { method: 'DELETE', auth: true }
    ),

  getEndOfDayReport: (date) =>
    request(
      `/admin/reports/end-of-day?date=${encodeURIComponent(date || '')}`,
      { auth: true }
    ),

  getKiotVietStatus: () => request('/admin/kiotviet/status', { auth: true }),

  getKiotVietBranches: () => request('/admin/kiotviet/branches', { auth: true }),

  testKiotViet: () => request('/admin/kiotviet/test', { method: 'POST', auth: true }),

  syncKiotViet: () => request('/admin/kiotviet/sync', { method: 'POST', auth: true }),

  async downloadCsv(month) {
    const token = getAdminToken();
    const response = await fetch(
      `${getApiBaseUrl()}/admin/export?month=${encodeURIComponent(month || '')}`,
      {
        headers: {
          Accept: 'text/csv',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      }
    );
    if (!response.ok) {
      await parseResponse(response);
      return;
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const fileName = match ? match[1] : `bao-cao-${month || 'thang'}.csv`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return fileName;
  }
};

export { getApiBaseUrl };
