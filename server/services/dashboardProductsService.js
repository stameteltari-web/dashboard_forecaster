const fs = require('fs');
const path = require('path');
const { DEFAULT_SETTINGS: LEWOTOBI_DEFAULTS } = require('../config/lewotobi');

const CONFIG_FILE = path.join(__dirname, '../data_dashboard_products.json');

const DEFAULT_VISIBLE_IDS = ['harian', 'mingguan', 'bandara', 'aerodrome', 'lewotobi', 'flight', 'nowcasting'];

const DEFAULT_PRODUCT_SETTINGS = {
  harian: {
    pdfTemplate: 'harian.ejs',
    recentInputCount: 3, // poin dari 0–3 input terakhir di modal Cari Template
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: true,
    formAssets: [],
  },
  mingguan: {
    pdfTemplate: 'mingguan.ejs',
    recentInputCount: 3, // poin dari 0–3 input terakhir di modal Cari Template
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: true,
    formAssets: [],
  },
  bandara: {
    pdfTemplate: '',
    recentInputCount: 3,
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: true,
    formAssets: [],
  },
  aerodrome: {
    pdfTemplate: 'aerodrome-warning.ejs',
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    wmoHeading: 'WOID42',
    opsConfig: {
      is24H: false,
      startUtc: '22:00',
      endUtc: '14:00',
    },
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: false,
    formAssets: [
      { key: 'kop_surat', label: 'Kop Surat Stasiun', url: '/templates/kop-surat.png', type: 'image' },
      { key: 'logo_bmkg', label: 'Logo BMKG', url: '/templates/bmkg-logo.png', type: 'image' },
    ],
  },
  flight: {
    pdfTemplate: 'flight-doc.ejs',
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: false,
    formAssets: [
      { key: 'himawari_eh', label: 'HIMAWARI-9 EH', url: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png', type: 'chart' },
      { key: 'cloudtype_bmkg', label: 'CLOUDTYPE BMKG', url: 'https://inderaja.bmkg.go.id/IMAGE/HCAI/CLC/HCAI_CLC_Indonesia.png', type: 'chart' },
    ],
  },
  nowcasting: {
    pdfTemplate: '',
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    wilayahDefault: 'Nusa Tenggara Timur',
    unitOrganisasi: 'Prakirawan BMKG Nusa Tenggara Timur',
    lamanResmi: 'https://nowcasting.bmkg.go.id',
    footerWeb: 'www.bmkg.go.id',
    footerSosmed: 'infoBMKG',
    footerCallCenter: 'call center 196',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: true,
    formAssets: [],
  },
  // Info Cuaca Kawasan G. Lewotobi Laki-Laki: daftar kecamatan & rekomendasi bawaan (config/lewotobi.js).
  lewotobi: {
    pdfTemplate: '', // PDF memakai templates/lewotobi.ejs (tidak diedit dari admin)
    sosmedEnabled: true, // hanya terbitan Cuaca Buruk (PD)
    ...LEWOTOBI_DEFAULTS,
  },
};

function getConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      return {
        visibleIds: Array.isArray(data.visibleIds) ? data.visibleIds : DEFAULT_VISIBLE_IDS,
        productSettings: {
          ...DEFAULT_PRODUCT_SETTINGS,
          ...(data.productSettings || {}),
        },
      };
    } catch (err) {
      console.error('[Dashboard Products Config] Error reading file:', err.message);
    }
  }
  return {
    visibleIds: DEFAULT_VISIBLE_IDS,
    productSettings: DEFAULT_PRODUCT_SETTINGS,
  };
}

function saveConfig(newConfig) {
  const current = getConfig();
  const visibleIds = Array.isArray(newConfig?.visibleIds)
    ? newConfig.visibleIds.filter((id) => typeof id === 'string')
    : current.visibleIds;

  const productSettings = newConfig?.productSettings
    ? { ...current.productSettings, ...newConfig.productSettings }
    : current.productSettings;

  const payload = { visibleIds, productSettings };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

module.exports = {
  getConfig,
  saveConfig,
  DEFAULT_VISIBLE_IDS,
  DEFAULT_PRODUCT_SETTINGS,
};
