/** Bentuk state form pengaturan Flight Document dari baris flight_doc_settings. Semua field wajib ikut: server menyimpan field yang hilang sebagai kosong. */
export function flightDefaultsFrom(settings = {}) {
  return {
    default_flight_number: settings.default_flight_number || '',
    default_route_from: settings.default_route_from || '',
    n8n_taf_metar_webhook_url: settings.n8n_taf_metar_webhook_url || '',
    n8n_sigmet_webhook_url: settings.n8n_sigmet_webhook_url || '',
    n8n_asset_webhook_url: settings.n8n_asset_webhook_url || '',
    icao_barat: settings.icao_barat || '',
    icao_timur: settings.icao_timur || '',
    asset_configs: Array.isArray(settings.asset_configs) ? settings.asset_configs : [],
  };
}
