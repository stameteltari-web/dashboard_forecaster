/**
 * Whitelist mapping from product type to database table name.
 * Prevents SQL injection via table name interpolation.
 */
const TABLE_MAP = {
  harian: 'database_harian',
  mingguan: 'database_prospek',
  bandara: 'database_bandara',
  aerodrome: 'database_aerodrome_warnings',
  flight: 'database_flight_doc',
  nowcasting: 'database_nowcasting',
  lewotobi: 'database_lewotobi',
  'siaran-pers': 'database_siaran_pers',
};

/**
 * Get validated table name from product type.
 * @param {string} type - Product type ('harian', 'mingguan', 'bandara', 'aerodrome', 'flight')
 * @returns {string} Validated table name
 * @throws {Error} If type is not in the whitelist
 */
function getTableForType(type) {
  const table = TABLE_MAP[type];
  if (!table) {
    throw new Error(`Invalid product type: "${type}". Must be one of: ${Object.keys(TABLE_MAP).join(', ')}`);
  }
  return table;
}

module.exports = { getTableForType, TABLE_MAP };
