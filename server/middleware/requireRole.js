function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const userRoles = Array.isArray(req.user?.roles) && req.user.roles.length > 0
      ? req.user.roles
      : (req.user?.role ? [req.user.role] : []);

    if (userRoles.length === 0) {
      return res.status(403).json({ status: 'error', error: 'Forbidden' });
    }
    // superadmin always has access to everything
    if (userRoles.includes('superadmin') || userRoles.some((r) => allowedRoles.includes(r))) {
      return next();
    }
    return res.status(403).json({ status: 'error', error: 'Forbidden' });
  };
}

module.exports = requireRole;
