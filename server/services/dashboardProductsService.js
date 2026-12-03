const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, '../data_dashboard_products.json');

const DEFAULT_VISIBLE_IDS = ['harian', 'mingguan', 'bandara', 'flight'];

function getConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (Array.isArray(data.visibleIds)) {
        return data;
      }
    } catch (err) {
      console.error('[Dashboard Products Config] Error reading file:', err.message);
    }
  }
  return { visibleIds: DEFAULT_VISIBLE_IDS };
}

function saveConfig(newConfig) {
  const visibleIds = Array.isArray(newConfig?.visibleIds)
    ? newConfig.visibleIds.filter((id) => typeof id === 'string')
    : DEFAULT_VISIBLE_IDS;
  const payload = { visibleIds };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

module.exports = {
  getConfig,
  saveConfig,
  DEFAULT_VISIBLE_IDS,
};
