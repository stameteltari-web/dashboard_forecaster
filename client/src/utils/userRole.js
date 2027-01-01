const DIVISION_LABEL = { OBSERVASI: 'Observer', FORECAST: 'Forecaster', TEKNISI: 'Teknisi', MANAJEMEN: 'Manajemen' };

export const nameOf = (user) => user?.display_name || user?.name || user?.username || '';

/** Sebutan akun. Observer disimpan dengan role forecaster, jadi pembedanya divisi. */
export function roleLabelOf(user) {
  if (!user) return 'Tamu';
  if (user.role === 'superadmin') return 'Superadmin';
  if (user.role === 'admin') return 'Admin';
  return DIVISION_LABEL[user.division] || 'Petugas';
}
