/**
 * Resolve default forecaster name from the logged-in user.
 * Excludes superadmin and non-matrix users (is_active_schedule === false).
 */
export function resolveDefaultForecasterName(user, forecasters = []) {
  if (!user) return '';
  const roles = Array.isArray(user.roles) ? user.roles : [user.role].filter(Boolean);
  if (roles.includes('superadmin')) return '';
  if (user.is_active_schedule === false) return '';

  const match = (forecasters || []).find(
    (f) =>
      (user.username && f.username === user.username) ||
      (user.display_name && f.name === user.display_name) ||
      (user.name && f.name === user.name) ||
      (user.username && f.name === user.username)
  );
  return match ? match.name : '';
}
