const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, '../data_display_config.json');

// Default layout if none exists
const DEFAULT_CONFIG = {
  theme: "glass-dark",
  background_url: "",
  layout_mode: "split-screen",
  widgets: [
    { id: "w1", type: "clock", position: "top-right", active: true },
    { id: "w2", type: "ticker_dinamika", speed: "normal", active: true },
    { id: "w3", type: "carousel_harian", position: "main", active: true }
  ]
};

function getConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return JSON.parse(data);
    } catch (err) {
      console.error("[Display Config] Error reading file:", err.message);
    }
  }
  return DEFAULT_CONFIG;
}

function saveConfig(newConfig) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(newConfig, null, 2), 'utf-8');
    return newConfig;
  } catch (err) {
    console.error("[Display Config] Error saving file:", err.message);
    throw err;
  }
}

module.exports = {
  getConfig,
  saveConfig
};
