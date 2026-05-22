const API_BASE = '/api';

/**
 * Wrapper that throws on non-2xx responses
 */
async function fetchWithError(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `HTTP ${res.status}: ${res.statusText}`);
  }
  return res.json();
}

function postJSON(url, payload) {
  return fetchWithError(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

const api = {
  // Auth
  login: (username, password) => postJSON(`${API_BASE}/auth/login`, { username, password }),
  checkAuth: () => fetchWithError(`${API_BASE}/auth/me`),
  logout: () => fetchWithError(`${API_BASE}/auth/logout`, { method: 'POST' }),

  // Admin Users
  getUsers: () => fetchWithError(`${API_BASE}/users`),
  createUser: (payload) => postJSON(`${API_BASE}/users`, payload),
  updateUser: (id, payload) => fetchWithError(`${API_BASE}/users/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteUser: (id) => fetchWithError(`${API_BASE}/users/${id}`, { method: 'DELETE' }),

  // Forecasters
  getForecasters: () => fetchWithError(`${API_BASE}/forecasters`),
  createForecaster: (payload) => postJSON(`${API_BASE}/forecasters`, payload),
  updateForecaster: (id, payload) => fetchWithError(`${API_BASE}/forecasters/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  batchForecasters: (forecasters) => postJSON(`${API_BASE}/forecasters/batch`, { forecasters }),
  deleteForecaster: (id) => fetchWithError(`${API_BASE}/forecasters/${id}`, { method: 'DELETE' }),

  // Daily
  saveDailyData: (payload) => postJSON(`${API_BASE}/daily/save`, payload),
  recallDaily: (tglId) => fetchWithError(`${API_BASE}/daily/recall?tglId=${tglId}`),
  getHarian: (tglId) => fetchWithError(`${API_BASE}/daily/recall?tglId=${tglId}`),

  // Weekly
  saveWeeklyData: (payload) => postJSON(`${API_BASE}/weekly/save`, payload),
  recallWeekly: (tglId) => fetchWithError(`${API_BASE}/weekly/recall?tglId=${tglId}`),
  getMingguan: (tglId) => fetchWithError(`${API_BASE}/weekly/recall?tglId=${tglId}`),

  // Bandara
  saveBandaraData: (payload) => postJSON(`${API_BASE}/bandara/save`, payload),
  recallBandara: (tglId) => fetchWithError(`${API_BASE}/bandara/recall?tglId=${tglId}`),
  getBandara: (tglId) => fetchWithError(`${API_BASE}/bandara/recall?tglId=${tglId}`),

  // Dashboard
  getDashboardData: () => fetchWithError(`${API_BASE}/dashboard`),

  // QC
  approveQC: (tglId, type) => postJSON(`${API_BASE}/qc/approve`, { tglId, type }),
  updateQCStatus: (tglId, status, type) => postJSON(`${API_BASE}/qc/update`, { tglId, status, type }),

  // SOP
  getDynamicSOP: () => fetchWithError(`${API_BASE}/sop`),
  getAllSOPs: () => fetchWithError(`${API_BASE}/sop/all`),
  createSOP: (payload) => postJSON(`${API_BASE}/sop`, payload),
  updateSOP: (id, payload) => fetchWithError(`${API_BASE}/sop/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteSOP: (id) => fetchWithError(`${API_BASE}/sop/${id}`, { method: 'DELETE' }),

  // Templates
  getTemplates: () => fetchWithError(`${API_BASE}/templates`),
  getAllTemplates: () => fetchWithError(`${API_BASE}/templates/all`),
  createTemplate: (payload) => postJSON(`${API_BASE}/templates`, payload),
  updateTemplate: (id, payload) => fetchWithError(`${API_BASE}/templates/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteTemplate: (id) => fetchWithError(`${API_BASE}/templates/${id}`, { method: 'DELETE' }),

  // Webhooks Admin
  getWebhooks: () => fetchWithError(`${API_BASE}/webhooks_admin`),
  createWebhook: (payload) => postJSON(`${API_BASE}/webhooks_admin`, payload),
  updateWebhook: (id, payload) => fetchWithError(`${API_BASE}/webhooks_admin/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteWebhook: (id) => fetchWithError(`${API_BASE}/webhooks_admin/${id}`, { method: 'DELETE' }),

  // Auto Format
  getAutoFormats: () => fetchWithError(`${API_BASE}/auto-format`),
  createAutoFormat: (payload) => postJSON(`${API_BASE}/auto-format`, payload),
  updateAutoFormat: (id, payload) => fetchWithError(`${API_BASE}/auto-format/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteAutoFormat: (id) => fetchWithError(`${API_BASE}/auto-format/${id}`, { method: 'DELETE' }),

  // PDF (GAS - existing)
  generatePDF: (tglId, type = 'harian') => {
    const ep = type === 'mingguan' ? `${API_BASE}/pdf/generate-mingguan` : `${API_BASE}/pdf/generate`;
    return postJSON(ep, { tglId });
  },
  convertPdfToPng: (tglId, type = 'harian') => postJSON(`${API_BASE}/pdf/convert-png`, { tglId, type }),

  // PDF (Puppeteer - new, for comparison)
  generatePDFPuppeteer: (tglId, type = 'harian') => {
    const ep = type === 'mingguan' 
      ? `${API_BASE}/pdf/generate-mingguan-puppeteer` 
      : `${API_BASE}/pdf/generate-puppeteer`;
    return postJSON(ep, { tglId });
  },
  pollJobStatus: (jobId) => fetchWithError(`${API_BASE}/pdf/job/${jobId}`),

  // Sosmed
  sendToN8N: (tglId, type = 'harian') => postJSON(`${API_BASE}/sosmed/send`, { tglId, type }),
  sendToWhatsapp: (tglId, type = 'harian') => postJSON(`${API_BASE}/sosmed/whatsapp`, { tglId, type }),
  resumeSosmed: (payload) => postJSON(`${API_BASE}/sosmed/resume`, payload),
  getSosmedConfig: (type) => fetchWithError(`${API_BASE}/sosmed/config/${type}`),
  updateSosmedConfig: (type, payload) => postJSON(`${API_BASE}/sosmed/config/${type}`, payload),
  updateSosmedStatus: (tglId, status, type = 'harian') => postJSON(`${API_BASE}/sosmed/status`, { tglId, status, type }),
  finalizeSosmed: (tglId, status, type = 'harian') => postJSON(`${API_BASE}/sosmed/finalize`, { tglId, status, type }),

  // Assets
  getAssets: () => fetchWithError(`${API_BASE}/assets`),
  saveAssets: (payload) => postJSON(`${API_BASE}/assets`, payload),
  analyzeAI: (index) => postJSON(`${API_BASE}/ai/analyze`, { index }),

  // History
  deleteHistory: (tglId, type) => fetchWithError(`${API_BASE}/dashboard/${type}/${tglId}`, { method: 'DELETE' }),

  // Ticker
  getTicker: () => fetchWithError(`${API_BASE}/ticker`),
  getTickerAdmin: () => fetchWithError(`${API_BASE}/ticker/admin`),
  createTicker: (payload) => postJSON(`${API_BASE}/ticker`, payload),
  toggleTicker: (id) => fetchWithError(`${API_BASE}/ticker/${id}/toggle`, { method: 'PATCH' }),
  deleteTicker: (id) => fetchWithError(`${API_BASE}/ticker/${id}`, { method: 'DELETE' }),
  
  // Quick Links
  getQuickLinks: () => fetchWithError(`${API_BASE}/quicklinks`),
  createQuickLink: (payload) => postJSON(`${API_BASE}/quicklinks`, payload),
  updateQuickLink: (id, payload) => fetchWithError(`${API_BASE}/quicklinks/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteQuickLink: (id) => fetchWithError(`${API_BASE}/quicklinks/${id}`, { method: 'DELETE' }),

  // Display Settings
  getDisplaySettings: () => fetchWithError(`${API_BASE}/display/settings`),
  saveDisplaySettings: (config) => postJSON(`${API_BASE}/display/settings`, config),
};

export default api;
