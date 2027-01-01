import { CLIENT_ID } from '@/utils/clientId';

const API_BASE = '/api';

function getCookie(name) {
  return document.cookie
    .split('; ')
    .find(row => row.startsWith(`${name}=`))
    ?.split('=')[1];
}

function withSecurityHeaders(options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = getCookie('csrfToken');
    if (csrfToken) headers['X-CSRF-Token'] = decodeURIComponent(csrfToken);
    headers['X-Client-Id'] = CLIENT_ID; // agar tab ini mengenali perubahan yang dibuatnya sendiri
  }
  return { ...options, headers, credentials: 'same-origin' };
}

// Jeda percobaan ulang GET saat server belum siap (mis. baru restart).
const RETRY_DELAYS_MS = [500, 1500];

// Hanya GET yang diulang: permintaan simpan/kirim tidak boleh terkirim dua kali.
async function fetchWithRetry(url, options) {
  const isGet = (options.method || 'GET').toUpperCase() === 'GET';
  for (let attempt = 0; ; attempt += 1) {
    const canRetry = isGet && attempt < RETRY_DELAYS_MS.length;
    try {
      const res = await fetch(url, withSecurityHeaders(options));
      if (!canRetry || ![502, 503].includes(res.status)) return res;
    } catch (err) {
      if (!canRetry || err.name === 'AbortError') throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
  }
}

/**
 * Wrapper that throws on non-2xx responses
 */
async function fetchWithError(url, options = {}) {
  const res = await fetchWithRetry(url, options);
  if (!res.ok) {
    const is401 = res.status === 401;
    if (is401 && !url.includes('/auth/login') && !url.includes('/auth/me')) {
      window.dispatchEvent(new Event('unauthorized'));
    }
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || body.message || `HTTP ${res.status}: ${res.statusText}`);
    err.status = res.status;
    err.isUnauthorized = is401;
    err.data = body;
    throw err;
  }
  return res.json();
}

const phenomenonSourceUrl = (params) => `${API_BASE}/dashboard/infographic-image/source?${new URLSearchParams(params)}`;

// POST JSON → file biner (PNG/ZIP). Nama file diambil dari Content-Disposition.
async function postForFile(url, payload, fallbackName) {
  const res = await fetch(
    url,
    withSecurityHeaders({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  );
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('unauthorized'));
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `HTTP ${res.status}: ${res.statusText}`);
  }
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  return { blob: await res.blob(), fileName: match ? match[1] : fallbackName };
}

// GET → file biner (PDF). Nama file dari Content-Disposition.
async function getForFile(url, fallbackName) {
  const res = await fetch(url, withSecurityHeaders({ method: 'GET' }));
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('unauthorized'));
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || body.message || `HTTP ${res.status}: ${res.statusText}`);
  }
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  return { blob: await res.blob(), fileName: match ? match[1] : fallbackName };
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
  getForecasterAccounts: () => fetchWithError(`${API_BASE}/auth/forecasters`),
  checkAuth: () => fetchWithError(`${API_BASE}/auth/me`),
  logout: () => fetchWithError(`${API_BASE}/auth/logout`, { method: 'POST' }),

  // Admin Users
  // Panel admin: ringkasan & audit log (admin/superadmin, hanya baca)
  getAdminSummary: () => fetchWithError(`${API_BASE}/admin/summary`),
  getAuditLogs: (params) => fetchWithError(`${API_BASE}/admin/audit-logs?${new URLSearchParams(params)}`),

  getUsers: () => fetchWithError(`${API_BASE}/users`),
  createUser: (payload) => postJSON(`${API_BASE}/users`, payload),
  updateUser: (id, payload) => fetchWithError(`${API_BASE}/users/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteUser: (id) => fetchWithError(`${API_BASE}/users/${id}`, { method: 'DELETE' }),

  // Forecasters
  getForecasters: () => fetchWithError(`${API_BASE}/forecasters`),
  updateForecaster: (id, payload) => fetchWithError(`${API_BASE}/forecasters/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  uploadForecasterTtd: (id, formData) => fetchWithError(`${API_BASE}/forecasters/${id}/ttd`, { method: 'POST', body: formData }),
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
  getLatestBandara: () => fetchWithError(`${API_BASE}/bandara/latest`),
  getPreviousWeekly: (beforeDate) => fetchWithError(`${API_BASE}/weekly/previous?before=${encodeURIComponent(beforeDate)}`),
  // Input terakhir untuk modal Cari Template. product: 'daily' | 'weekly' | 'bandara'.
  getRecentInputs: (product, excludeDate) => fetchWithError(
    `${API_BASE}/${product}/recent${excludeDate ? `?exclude=${encodeURIComponent(excludeDate)}` : ''}`
  ),
  // Preview infografis dari isian form (belum disimpan) → { slides }
  previewBandaraInfographic: (payload) => postJSON(`${API_BASE}/bandara/preview-infographic`, payload),

  // Sosmed (alur baru: preview infografis → Kirim). Payload n8n: produk, links, caption.
  // recordId = id record, untuk produk yang bisa lebih dari satu per tanggal (Lewotobi, Siaran Pers).
  publishSosmed: ({ type, tglId, recordId, groupId, theme }) => postJSON(`${API_BASE}/sosmed/publish`, { type, tglId, recordId: ['lewotobi', 'siaran-pers'].includes(type) ? recordId : undefined, groupId: groupId || undefined, theme: theme || undefined }),
  getSosmedCaptionKeys: () => fetchWithError(`${API_BASE}/sosmed/caption-keys`),
  previewSosmedCaption: ({ type, template }) => postJSON(`${API_BASE}/sosmed/caption-preview`, { type, template }),

  // Dashboard
  getDashboardData: () => fetchWithError(`${API_BASE}/dashboard`),
  renderArchiveInfographic: (payload) => postJSON(`${API_BASE}/dashboard/render-infographic`, payload),
  // Arsip Seluruh Produk: daftar terpaginasi + filter server, riwayat, versi, catat unduhan, ekspor CSV.
  // Kartu "Prioritas & Status Produk" (hanya baca, butuh login).
  getAlarms: () => fetchWithError(`${API_BASE}/alarms`),
  getAlarmSound: () => fetchWithError(`${API_BASE}/alarms/sound`),
  saveAlarmSound: (sound) => fetchWithError(`${API_BASE}/alarms/sound`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sound) }),
  getAlarmClip: (v) => getForFile(`${API_BASE}/alarms/sound/file?v=${v}`, 'alarm.wav').then((r) => r.blob),
  uploadAlarmClip: (blob) => fetchWithError(`${API_BASE}/alarms/sound/file`, { method: 'PUT', headers: { 'Content-Type': 'audio/wav' }, body: blob }),
  getAlarmSettings: () => fetchWithError(`${API_BASE}/alarms/settings`),
  saveAlarmSettings: (settings) => fetchWithError(`${API_BASE}/alarms/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) }),
  getProductionStatus: (view) => fetchWithError(`${API_BASE}/dashboard/production-status${view ? `?view=${view}` : ''}`),
  getObserverSummary: () => fetchWithError(`${API_BASE}/dashboard/observer/summary`),
  getObserverLog: (date) => fetchWithError(`${API_BASE}/dashboard/observer/log?date=${date}`),
  getArchive: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return fetchWithError(`${API_BASE}/dashboard/archive${qs ? `?${qs}` : ''}`);
  },
  getArchiveHistory: (type, key) =>
    fetchWithError(`${API_BASE}/dashboard/archive/${encodeURIComponent(type)}/${encodeURIComponent(key)}/history`),
  getArchiveVersion: (type, key, versionNo) =>
    fetchWithError(`${API_BASE}/dashboard/archive/${encodeURIComponent(type)}/${encodeURIComponent(key)}/versions/${versionNo}`),
  logArchiveActivity: (type, key, payload) =>
    postJSON(`${API_BASE}/dashboard/archive/${encodeURIComponent(type)}/${encodeURIComponent(key)}/activity`, payload),
  exportArchiveCsv: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return getForFile(`${API_BASE}/dashboard/archive/export.csv${qs ? `?${qs}` : ''}`, 'Arsip_Produk.csv');
  },
  // Ekspor PNG dirender server (Chromium) agar identik dengan preview. payload: { type, tglId, recordId, slideId }
  downloadInfographicPng: (payload) => postForFile(`${API_BASE}/dashboard/infographic-png`, payload, 'infografis.png'),
  // Semua slide aktif sebagai ZIP. payload: { type, tglId, recordId }
  downloadInfographicZip: (payload) => postForFile(`${API_BASE}/dashboard/infographic-zip`, payload, 'infografis.zip'),
  // Grup infografis aktif untuk pemilih grup: { ready, groups[], defaultId }
  getActiveInfographicGroups: (type) => fetchWithError(`${API_BASE}/dashboard/infographic-groups?type=${encodeURIComponent(type)}`),
  uploadInfographicImage: ({ type, tglId, phenomenonId, file }) => {
    const formData = new FormData();
    formData.append('type', type);
    formData.append('tglId', tglId);
    formData.append('phenomenonId', phenomenonId);
    formData.append('image', file);
    return fetchWithError(`${API_BASE}/dashboard/infographic-image`, { method: 'POST', body: formData });
  },
  deletePhenomenonImage: (params) => fetchWithError(`${API_BASE}/dashboard/infographic-image?${new URLSearchParams(params)}`, { method: 'DELETE' }),
  // Gambar fenomena dari sumber resmi. params: { type, phenomenonId } → { items[{ id, kunci, label, sumber, waktu }], catatan }
  getPhenomenonSources: (params) => fetchWithError(`${API_BASE}/dashboard/infographic-image/sources?${new URLSearchParams(params)}`),
  // Isi satu gambar sumber. params: { type, phenomenonId, id }
  phenomenonSourceUrl,
  getPhenomenonSourceImage: (params) => getForFile(phenomenonSourceUrl(params), 'gambar'),

  // QC
  // recordId wajib untuk siaran-pers (bisa beberapa per tanggal); diabaikan untuk produk lain.
  approveQC: (tglId, type, recordId) => postJSON(`${API_BASE}/qc/approve`, { tglId, type, recordId }),
  updateQCStatus: (tglId, status, type) => postJSON(`${API_BASE}/qc/update`, { tglId, status, type }),

  // SOP
  getDynamicSOP: () => fetchWithError(`${API_BASE}/sop`),
  getAllSOPs: () => fetchWithError(`${API_BASE}/sop/all`),
  createSOP: (payload) => postJSON(`${API_BASE}/sop`, payload),
  updateSOP: (id, payload) => fetchWithError(`${API_BASE}/sop/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteSOP: (id) => fetchWithError(`${API_BASE}/sop/${id}`, { method: 'DELETE' }),

  // Templates
  getTemplates: () => fetchWithError(`${API_BASE}/templates`),
  getAllTemplates: (productId) =>
    fetchWithError(`${API_BASE}/templates/all${productId ? `?productId=${encodeURIComponent(productId)}` : ''}`),
  createTemplate: (payload) => postJSON(`${API_BASE}/templates`, payload),
  updateTemplate: (id, payload) => fetchWithError(`${API_BASE}/templates/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteTemplate: (id) => fetchWithError(`${API_BASE}/templates/${id}`, { method: 'DELETE' }),

  // Webhooks Admin
  getWebhookDefaults: () => fetchWithError(`${API_BASE}/webhooks_admin/defaults`),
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
  previewHarianPuppeteer: (payload) => postJSON(`${API_BASE}/pdf/preview-harian-puppeteer`, payload),
  previewMingguanPuppeteer: (payload) => postJSON(`${API_BASE}/pdf/preview-mingguan-puppeteer`, payload),
  downloadPdfFile: (url) => getForFile(url, decodeURIComponent(url.split('/').pop())),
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
  getPersonalTicker: () => fetchWithError(`${API_BASE}/ticker/personal`),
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

  // Dashboard Products Visibility
  getDashboardProducts: () => fetchWithError(`${API_BASE}/dashboard-products`),
  saveDashboardProducts: (config) => postJSON(`${API_BASE}/dashboard-products`, config),
  getPhenomenonRules: (formId) => fetchWithError(`${API_BASE}/dashboard-products/phenomenon-rules/${encodeURIComponent(formId)}`),

  // Logbook
  getLogbook: () => fetchWithError(`${API_BASE}/logbook`),
  createLogbook: (note) => postJSON(`${API_BASE}/logbook`, { note }),

  // Profile
  getProfile: () => fetchWithError(`${API_BASE}/profile`),
  getMyActivity: (page = 1) => fetchWithError(`${API_BASE}/profile/activity?page=${page}`),
  updateProfile: (payload) => fetchWithError(`${API_BASE}/profile`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  uploadAvatar: (formData) => fetchWithError(`${API_BASE}/profile/avatar`, { method: 'POST', body: formData }),
  uploadProfileTtd: (formData) => fetchWithError(`${API_BASE}/profile/ttd`, { method: 'POST', body: formData }),

  // Jadwal Dinas & Master Shift
  getShiftCodes: () => fetchWithError(`${API_BASE}/schedules/shift-codes`),
  updateShiftCodeSops: (code, tasks) => fetchWithError(`${API_BASE}/schedules/shift-codes/${encodeURIComponent(code)}/sops`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tasks }) }),
  getMonthlySchedule: (month, year) => fetchWithError(`${API_BASE}/schedules/monthly?month=${month}&year=${year}`),
  createMonthlySchedule: (month, year) => postJSON(`${API_BASE}/schedules/monthly`, { month, year }),
  updateScheduleCell: (scheduleId, payload) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/cell`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  updateScheduleRange: (scheduleId, payload) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/range`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  ocrParseSchedule: (scheduleId, formData) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/ocr-parse`, { method: 'POST', body: formData }),
  bulkImportSchedule: (scheduleId, payload) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/bulk-import`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  updateScheduleUserDivision: (scheduleId, payload) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/user-division`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  updateScheduleDivisions: (scheduleId, divisions) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/divisions`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ divisions }) }),
  deleteMonthlySchedule: (scheduleId) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}`, { method: 'DELETE' }),
  updateScheduleMetadata: (scheduleId, payload) => fetchWithError(`${API_BASE}/schedules/monthly/${scheduleId}/metadata`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  publishMonthlySchedule: (scheduleId) => postJSON(`${API_BASE}/schedules/monthly/${scheduleId}/publish`, {}),
  archiveMonthlySchedule: (scheduleId) => postJSON(`${API_BASE}/schedules/monthly/${scheduleId}/archive`, {}),
  applyTeamDefaults: (scheduleId, overwrite = true) => postJSON(`${API_BASE}/schedules/monthly/${scheduleId}/apply-team-defaults`, { overwrite }),
  updateTeamLeaders: (payload) => fetchWithError(`${API_BASE}/schedules/team-leaders`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  getScheduleArchives: () => fetchWithError(`${API_BASE}/schedules/archives`),
  getSchedulePdfUrl: (scheduleId) => `${API_BASE}/schedules/monthly/${scheduleId}/pdf`,
  getMySchedule: (month, year) => fetchWithError(`${API_BASE}/schedules/my?month=${month}&year=${year}`),
  getMyTodaySop: () => fetchWithError(`${API_BASE}/schedules/my/today-sop`),

  // Tukar Dinas (Shift Swaps)
  getShiftSwaps: () => fetchWithError(`${API_BASE}/shift-swaps`),
  getShiftSwapLogs: (id) => fetchWithError(`${API_BASE}/shift-swaps/${id}/logs`),
  createShiftSwap: (payload) => postJSON(`${API_BASE}/shift-swaps`, payload),
  respondShiftSwapPeer: (id, action) => postJSON(`${API_BASE}/shift-swaps/${id}/peer-respond`, { action }),
  respondShiftSwapAdmin: (id, action, admin_note = '') => postJSON(`${API_BASE}/shift-swaps/${id}/admin-respond`, { action, admin_note }),
  cancelShiftSwap: (id) => postJSON(`${API_BASE}/shift-swaps/${id}/cancel`, {}),

  // Infografis EJS Templates
  getInfographicForms: () => fetchWithError(`${API_BASE}/infographics/forms`),
  getInfographicSlides: (formId) => fetchWithError(`${API_BASE}/infographics/forms/${encodeURIComponent(formId)}/slides`),
  createInfographicSlide: (formId, payload) => postJSON(`${API_BASE}/infographics/forms/${encodeURIComponent(formId)}/slides`, payload),
  updateInfographicSlide: (id, payload) => fetchWithError(`${API_BASE}/infographics/slides/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteInfographicSlide: (id) => fetchWithError(`${API_BASE}/infographics/slides/${id}`, { method: 'DELETE' }),
  reorderInfographicSlides: (formId, orderedIds) => fetchWithError(`${API_BASE}/infographics/forms/${encodeURIComponent(formId)}/reorder`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderedIds }) }),
  previewInfographicEjs: (payload) => postJSON(`${API_BASE}/infographics/preview`, payload),
  // Editor visual infografis: satu slide, riwayat versi, dan pustaka gambar
  getInfographicSlide: (id) => fetchWithError(`${API_BASE}/infographics/slides/${id}`),
  getInfographicVersions: (id) => fetchWithError(`${API_BASE}/infographics/slides/${id}/versions`),
  getInfographicVersion: (id, versionId) => fetchWithError(`${API_BASE}/infographics/slides/${id}/versions/${versionId}`),
  restoreInfographicVersion: (id, versionId) => postJSON(`${API_BASE}/infographics/slides/${id}/versions/${versionId}/restore`, {}),
  getInfographicImages: () => fetchWithError(`${API_BASE}/infographics/images`),
  uploadInfographicLibraryImage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return fetchWithError(`${API_BASE}/infographics/images`, { method: 'POST', body: formData });
  },
  deleteInfographicImage: (name) => fetchWithError(`${API_BASE}/infographics/images/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  infographicImageUrl: (name) => `${API_BASE}/infographics/images/${encodeURIComponent(name)}`,
  // Grup infografis (admin)
  getInfographicGroups: (formId) => fetchWithError(`${API_BASE}/infographics/forms/${encodeURIComponent(formId)}/groups`),
  createInfographicGroup: (formId, payload) => postJSON(`${API_BASE}/infographics/forms/${encodeURIComponent(formId)}/groups`, payload),
  updateInfographicGroup: (id, payload) => fetchWithError(`${API_BASE}/infographics/groups/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  deleteInfographicGroup: (id) => fetchWithError(`${API_BASE}/infographics/groups/${id}`, { method: 'DELETE' }),
  uploadInfographicGroupBackground: (id, { file, slideId }) => {
    const formData = new FormData();
    if (slideId) formData.append('slideId', String(slideId));
    formData.append('image', file);
    return fetchWithError(`${API_BASE}/infographics/groups/${id}/background`, { method: 'POST', body: formData });
  },
  deleteInfographicGroupBackground: (id, slideId) => fetchWithError(`${API_BASE}/infographics/groups/${id}/background${slideId ? `?slideId=${slideId}` : ''}`, { method: 'DELETE' }),
  infographicGroupBackgroundUrl: (id, slideId, version = '') => `${API_BASE}/infographics/groups/${id}/background-image?${slideId ? `slideId=${slideId}&` : ''}v=${encodeURIComponent(version)}`,

  // Flight Document
  getFlightDocDefaults: () => fetchWithError(`${API_BASE}/flight-doc/defaults`),
  updateFlightDocDefaults: (payload) => fetchWithError(`${API_BASE}/flight-doc/defaults`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  recallFlightDoc: (tglId, jamUtc) => fetchWithError(`${API_BASE}/flight-doc/recall?tglId=${encodeURIComponent(tglId)}&jamUtc=${encodeURIComponent(jamUtc)}`),
  saveFlightDoc: (payload) => postJSON(`${API_BASE}/flight-doc/save`, payload),
  fetchFlightTafMetar: (tglId, jamUtc) => postJSON(`${API_BASE}/flight-doc/fetch-taf-metar`, { tglId, jamUtc }),
  fetchFlightSigmet: (tglId, jamUtc) => postJSON(`${API_BASE}/flight-doc/fetch-sigmet`, { tglId, jamUtc }),
  fetchFlightAssets: (tglId, jamUtc, customAssets) => postJSON(`${API_BASE}/flight-doc/fetch-assets`, { tglId, jamUtc, customAssets }),
  uploadFlightAsset: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return fetchWithError(`${API_BASE}/flight-doc/upload-asset`, { method: 'POST', body: formData });
  },
  getFlightDocPdfUrl: (docKey) => `${API_BASE}/flight-doc/${encodeURIComponent(docKey)}/pdf`,
  getFlightDocDocxUrl: (docKey) => `${API_BASE}/flight-doc/${encodeURIComponent(docKey)}/docx`,
  downloadFlightDocDocx: async (payload) => {
    const res = await fetch(
      `${API_BASE}/flight-doc/generate-docx`,
      withSecurityHeaders({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || body.message || `HTTP ${res.status}: ${res.statusText}`);
    }
    const blob = await res.blob();
    const safeJam = String(payload?.jamUtc || '00').replace(/:/g, '');
    return {
      blob,
      fileName: `FLIGHT_DOC_${payload?.tglId || 'DOC'}_${safeJam}UTC.docx`,
    };
  },
  previewFlightDocPuppeteer: (payload) => postJSON(`${API_BASE}/flight-doc/preview-puppeteer`, payload),
  generateFlightDocPdf: (payload) => postJSON(`${API_BASE}/flight-doc/generate-pdf`, payload),

  // Info Cuaca Kawasan G. Lewotobi Laki-Laki
  getLewotobiOptions: () => fetchWithError(`${API_BASE}/lewotobi/options`),
  getLewotobiMap: () => fetchWithError(`${API_BASE}/lewotobi/map`),
  // GeoJSON batas wilayah NTT (ntt_kabkota / ntt_kecamatan) untuk peta interaktif & infografis
  getGeoLayer: (layer) => fetchWithError(`${API_BASE}/geo/${encodeURIComponent(layer)}`),
  listLewotobi: (tgl) => fetchWithError(`${API_BASE}/lewotobi/list?tgl=${encodeURIComponent(tgl)}`),
  getLatestLewotobi: () => fetchWithError(`${API_BASE}/lewotobi/latest`),
  getLewotobi: (id) => fetchWithError(`${API_BASE}/lewotobi/${encodeURIComponent(id)}`),
  saveLewotobi: (payload) => postJSON(`${API_BASE}/lewotobi/save`, payload),
  previewLewotobi: (payload) => postJSON(`${API_BASE}/lewotobi/preview`, payload),
  deleteLewotobi: (id) => fetchWithError(`${API_BASE}/lewotobi/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  downloadLewotobiPdf: (id) => getForFile(`${API_BASE}/lewotobi/${encodeURIComponent(id)}/pdf`, `Info_Cuaca_Lewotobi_${id}.pdf`),

  // Siaran Pers
  getSiaranPersOptions: () => fetchWithError(`${API_BASE}/siaran-pers/options`),
  listSiaranPers: () => fetchWithError(`${API_BASE}/siaran-pers/list`),
  getSiaranPers: (id) => fetchWithError(`${API_BASE}/siaran-pers/${encodeURIComponent(id)}`),
  saveSiaranPers: (payload) => postJSON(`${API_BASE}/siaran-pers/save`, payload),
  previewSiaranPers: (payload) => postForFile(`${API_BASE}/siaran-pers/preview`, payload, 'Siaran_Pers.pdf'),
  previewSiaranPersInfographic: (payload) => postJSON(`${API_BASE}/siaran-pers/preview-infographic`, payload),
  deleteSiaranPers: (id) => fetchWithError(`${API_BASE}/siaran-pers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  downloadSiaranPers: (id, format) => getForFile(`${API_BASE}/siaran-pers/${encodeURIComponent(id)}/${format}`, `Siaran_Pers_${id}.${format}`),

  // Aerodrome & Wind Shear Warning
  getAerodromeWarnings: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.tglUtc) qs.set('tglUtc', params.tglUtc);
    if (params.type) qs.set('type', params.type);
    if (params.status) qs.set('status', params.status);
    const qStr = qs.toString();
    return fetchWithError(`${API_BASE}/aerodrome/list${qStr ? `?${qStr}` : ''}`);
  },
  getNextAerodromeSeq: (tglUtc, type) =>
    fetchWithError(`${API_BASE}/aerodrome/next-seq?tglUtc=${encodeURIComponent(tglUtc)}&type=${encodeURIComponent(type)}`),
  getDefaultAerodromeVerifikator: () => fetchWithError(`${API_BASE}/aerodrome/default-verifikator`),
  saveAerodromeWarning: (payload) => postJSON(`${API_BASE}/aerodrome/save`, payload),
  generateAerodromePdf: (id) => postJSON(`${API_BASE}/aerodrome/${id}/generate-pdf`, {}),
  getAerodromePdfDownloadUrl: (id) => `${API_BASE}/aerodrome/${id}/pdf`,
  endAerodromeWarning: (id) => postJSON(`${API_BASE}/aerodrome/${id}/end`, {}),
  deleteAerodromeWarning: (id) => fetchWithError(`${API_BASE}/aerodrome/${id}`, { method: 'DELETE' }),

  // Dashboard Products & Consolidated Config
  getKatimForecaster: () => fetchWithError(`${API_BASE}/dashboard-products/katim-forecaster`),
  getProductEjsTemplate: (filename) =>
    fetchWithError(`${API_BASE}/dashboard-products/ejs-template/${encodeURIComponent(filename)}`),
  saveProductEjsTemplate: (filename, content) =>
    fetchWithError(`${API_BASE}/dashboard-products/ejs-template/${encodeURIComponent(filename)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }),
  previewProductEjsTemplate: (content, dummyData) =>
    postJSON(`${API_BASE}/dashboard-products/ejs-preview`, { content, dummyData }),

  // Nowcasting (Perban 9 / 2022)
  getNowcastingList: () => fetchWithError(`${API_BASE}/nowcasting`),
  getNowcastingById: (id) => fetchWithError(`${API_BASE}/nowcasting/${id}`),
  saveNowcasting: (payload) => postJSON(`${API_BASE}/nowcasting`, payload),
  updateNowcasting: (id, payload) =>
    fetchWithError(`${API_BASE}/nowcasting/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteNowcasting: (id) => fetchWithError(`${API_BASE}/nowcasting/${id}`, { method: 'DELETE' }),
  getNowcastingMapData: () => fetchWithError(`${API_BASE}/nowcasting/map-data`),
  uploadNowcastingMap: (file) => {
    const formData = new FormData();
    formData.append('mapFile', file);
    return fetchWithError(`${API_BASE}/nowcasting/upload-map`, { method: 'POST', body: formData });
  },
  updateNowcastingMapConfig: (payload) =>
    fetchWithError(`${API_BASE}/nowcasting/map-config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Database TAF
  getTafDb: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.month) qs.set('month', params.month);
    if (params.unassignedOnly) qs.set('unassignedOnly', 'true');
    if (params.search) qs.set('search', params.search);
    const q = qs.toString();
    return fetchWithError(`${API_BASE}/taf-db${q ? `?${q}` : ''}`);
  },
  saveTafDb: (payload) => postJSON(`${API_BASE}/taf-db`, payload),
  // TAF Validator (SOP TAF 2025) — hanya baca
  // keepalive: laporan "selesai mengedit" tetap terkirim saat tab ditutup
  setEditing: (payload) => fetchWithError(`${API_BASE}/realtime/editing`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  sendTafGts: (payload) => postJSON(`${API_BASE}/taf-validator/send-gts`, payload),
  sendMetarGts: (payload) => postJSON(`${API_BASE}/metar-validator/send-gts`, payload),
  sendAerodromeGts: (id, force) => postJSON(`${API_BASE}/aerodrome/${id}/send-gts`, { force }),
  validateTaf: (payload) => postJSON(`${API_BASE}/taf-validator/validate`, payload),
  syncTafValidatorMetar: (icao = 'WATT') => postJSON(`${API_BASE}/taf-validator/sync-metar`, { icao }),
  // METAR Validator (Perdeputi BMKG 1/2017) — hanya baca
  validateMetar: (payload) => postJSON(`${API_BASE}/metar-validator/validate`, payload),
  // Met Report Teks (METAR → teks) & Met Report Generator (teks → dokumen); tidak menyimpan ke server
  getMetReportRecent: () => fetchWithError(`${API_BASE}/met-report/recent`),
  previewMetReportDoc: (payload) => postJSON(`${API_BASE}/met-report/preview`, payload),
  sendMetReportWa: (text, force, reportId) => postJSON(`${API_BASE}/met-report/send-wa`, { text, force, reportId }),
  getSavedMetReports: ({ from, to }) => fetchWithError(`${API_BASE}/met-report/saved?${new URLSearchParams({ from, to })}`),
  saveMetReport: (payload) => postJSON(`${API_BASE}/met-report/saved`, payload),
  getBmkgsatuTemplates: () => fetchWithError(`${API_BASE}/bmkgsatu/templates`),
  saveBmkgsatuTemplate: (payload) => postJSON(`${API_BASE}/bmkgsatu/templates`, payload),
  deleteBmkgsatuTemplate: (id) => fetchWithError(`${API_BASE}/bmkgsatu/templates/${id}`, { method: 'DELETE' }),
  deleteMetReport: (id) => fetchWithError(`${API_BASE}/met-report/saved/${id}`, { method: 'DELETE' }),
  downloadSavedMetReportPdf: (payload) => postForFile(`${API_BASE}/met-report/saved/pdf`, payload, 'MET_REPORT.pdf'),
  downloadMetReportPdf: (payload) => postForFile(`${API_BASE}/met-report/pdf`, payload, 'MET_REPORT.pdf'),
  draftMetReport: (payload) => postJSON(`${API_BASE}/met-report/draft`, payload),
  // GenME45 (sandi synop dari n8n → formulir ME.45) — tidak menyimpan
  getMetarDocList: (payload) => postJSON(`${API_BASE}/metar-doc/list`, payload),
  downloadMetarDocPdf: (payload) => postForFile(`${API_BASE}/metar-doc/pdf`, payload, 'METAR_WATT.pdf'),
  getMe45: (range) => postJSON(`${API_BASE}/me45`, range),
  downloadMe45Excel: (range) => postForFile(`${API_BASE}/me45/excel`, range, 'ME45.xlsx'),
  // Get Wxrev (webhook n8n) — tidak menyimpan
  getWxrev: () => fetchWithError(`${API_BASE}/wxrev`),
  getTafAerodromes: () => fetchWithError(`${API_BASE}/taf-validator/aerodromes`),
  syncTafFromN8n: () => postJSON(`${API_BASE}/taf-db/sync`, {}),
  importTafCsv: (csv, fileName) => postJSON(`${API_BASE}/taf-db/import-csv`, { csv, fileName }),
  assignTafForecaster: (id, payload) =>
    fetchWithError(`${API_BASE}/taf-db/${id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteTafDb: (id) => fetchWithError(`${API_BASE}/taf-db/${id}`, { method: 'DELETE' }),

  // Database METAR
  getMetarDb: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.month) qs.set('month', params.month);
    if (params.unassignedOnly) qs.set('unassignedOnly', 'true');
    if (params.search) qs.set('search', params.search);
    const q = qs.toString();
    return fetchWithError(`${API_BASE}/metar-db${q ? `?${q}` : ''}`);
  },
  syncMetarFromN8n: () => postJSON(`${API_BASE}/metar-db/sync`, {}),
  importMetarCsv: (csv, fileName) => postJSON(`${API_BASE}/metar-db/import-csv`, { csv, fileName }),
  saveMetarManual: (payload) => postJSON(`${API_BASE}/metar-db`, payload),
  assignMetarObserver: (id, payload) =>
    fetchWithError(`${API_BASE}/metar-db/${id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  assignMetarObserverBulk: (payload) => postJSON(`${API_BASE}/metar-db/assign-bulk`, payload),
  deleteMetarDb: (id) => fetchWithError(`${API_BASE}/metar-db/${id}`, { method: 'DELETE' }),

  // TAF Verification & Performa
  runTafVerification: (payload = {}) => postJSON(`${API_BASE}/taf-verification/run`, payload),
  getTafVerificationResults: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.month) qs.set('month', params.month);
    if (params.forecaster) qs.set('forecaster', params.forecaster);
    const q = qs.toString();
    return fetchWithError(`${API_BASE}/taf-verification/results${q ? `?${q}` : ''}`);
  },
  // Rekap kualitas sandi METAR/SPECI per observer (skor METAR Validator)
  getMetarQuality: ({ year, month, observer } = {}) => {
    const qs = new URLSearchParams();
    if (year) qs.set('year', year);
    if (month) qs.set('month', month);
    if (observer) qs.set('observer', observer);
    return fetchWithError(`${API_BASE}/metar-db/quality?${qs}`);
  },
  getTafPerformance: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.year) qs.set('year', params.year);
    if (params.month) qs.set('month', params.month);
    if (params.forecaster) qs.set('forecaster', params.forecaster);
    const q = qs.toString();
    return fetchWithError(`${API_BASE}/taf-verification/performance${q ? `?${q}` : ''}`);
  },
  getTafReportPdfUrl: (date) => `${API_BASE}/taf-verification/report-pdf?date=${encodeURIComponent(date)}`,
  checkTafReport: (date) => fetchWithError(`${API_BASE}/taf-verification/report-check?date=${encodeURIComponent(date)}`),
  downloadTafReportPdf: (date) =>
    getForFile(`${API_BASE}/taf-verification/report-pdf?date=${encodeURIComponent(date)}`, `Laporan_Verifikasi_TAFOR_${date}.pdf`),
  summarizeTafRecap: (recap, period) => postJSON(`${API_BASE}/taf-verification/ai-summary`, { recap, period }),

  // Prakicu Verifikator. month: 'YYYY-MM'
  getPrakicuOptions: () => fetchWithError(`${API_BASE}/prakicu/options`),
  getPrakicuVerifikasi: (month) => fetchWithError(`${API_BASE}/prakicu/verifikasi?month=${month}`),
  downloadPrakicuPdf: (month) => getForFile(`${API_BASE}/prakicu/verifikasi/pdf?month=${month}`, `Verifikasi_Prakicu_${month}.pdf`),
  getPrakicuHarian: (month) => fetchWithError(`${API_BASE}/prakicu/harian?month=${month}`),
  savePrakicuHarian: (payload) => postJSON(`${API_BASE}/prakicu/harian`, payload),
  deletePrakicuHarian: (tgl) => fetchWithError(`${API_BASE}/prakicu/harian/${tgl}`, { method: 'DELETE' }),
  bacaPrakicuJson: (text) => postJSON(`${API_BASE}/prakicu/baca-json`, { text }),
  bacaPrakicuGambar: (files, ikon) => {
    const formData = new FormData();
    formData.append('ikon', JSON.stringify(ikon));
    files.forEach((f) => formData.append('images', f));
    return fetchWithError(`${API_BASE}/prakicu/baca-gambar`, { method: 'POST', body: formData });
  },
  getCurahHujan: (month) => fetchWithError(`${API_BASE}/prakicu/ch?month=${month}`),
  downloadTemplateCh: (month) => getForFile(`${API_BASE}/prakicu/ch/template?month=${month}`, `Curah_Hujan_${month}.xlsx`),
  bacaCurahHujan: ({ file, month, penakaran, mapping }) => {
    const formData = new FormData();
    formData.append('month', month);
    formData.append('penakaran', penakaran ? '1' : '0');
    formData.append('mapping', JSON.stringify(mapping || {}));
    formData.append('file', file);
    return fetchWithError(`${API_BASE}/prakicu/ch/baca`, { method: 'POST', body: formData });
  },
  saveCurahHujan: (items) => fetchWithError(`${API_BASE}/prakicu/ch`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  }),

  // CLIMAT. bulan: 'YYYY-MM'
  getClimatOptions: () => fetchWithError(`${API_BASE}/climat/options`),
  getClimat: (bulan) => fetchWithError(`${API_BASE}/climat/${bulan}`),
  hitungClimat: (bulan, payload) => postJSON(`${API_BASE}/climat/${bulan}/hitung`, payload),
  saveClimat: (bulan, payload) => fetchWithError(`${API_BASE}/climat/${bulan}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  unggahClimat: (bulan, files, versi) => {
    const formData = new FormData();
    formData.append('versi', String(versi));
    files.forEach((f) => formData.append('files', f));
    return fetchWithError(`${API_BASE}/climat/${bulan}/unggah`, { method: 'POST', body: formData });
  },
  getClimatNilai: (bulanKe) => fetchWithError(`${API_BASE}/climat/nilai?bulan=${bulanKe}`),
  saveClimatNilai: (items) => fetchWithError(`${API_BASE}/climat/nilai`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  }),
  getClimatPetugas: () => fetchWithError(`${API_BASE}/climat/petugas`),
  saveClimatPetugas: (ids) => fetchWithError(`${API_BASE}/climat/petugas`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  }),

  // Admin Database Webhooks (TAF & METAR)
  getDatabaseWebhooksAdmin: () => fetchWithError(`${API_BASE}/database-webhooks-admin`),
  updateDatabaseWebhooksAdmin: (payload) =>
    fetchWithError(`${API_BASE}/database-webhooks-admin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  testDatabaseMetarWebhook: () => postJSON(`${API_BASE}/database-webhooks-admin/test-metar`, {}),
  testDatabaseTafWebhook: () => postJSON(`${API_BASE}/database-webhooks-admin/test-taf`, {}),
};

export default api;
