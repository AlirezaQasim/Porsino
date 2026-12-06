const { AppError } = require('./errorMiddleware');

function hasPermission(user, key) {
  if (!user) return false;
  if (user.isAdmin) return true;
  return Array.isArray(user.permissions) && user.permissions.includes(key);
}

function requirePermissions(...requiredKeys) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'NOT_AUTHENTICATED', 'Authentication required.'));
    }
    if (req.user.isAdmin) {
      return next();
    }
    const granted = new Set(req.user.permissions || []);
    const ok = requiredKeys.every((key) => granted.has(key));
    if (!ok) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission for this action.', {
          required: requiredKeys,
        }),
      );
    }
    return next();
  };
}

function requireAnyPermission(...requiredKeys) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'NOT_AUTHENTICATED', 'Authentication required.'));
    }
    if (req.user.isAdmin) {
      return next();
    }
    const granted = new Set(req.user.permissions || []);
    const ok = requiredKeys.some((key) => granted.has(key));
    if (!ok) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission for this action.', {
          requiredAny: requiredKeys,
        }),
      );
    }
    return next();
  };
}

module.exports = { hasPermission, requirePermissions, requireAnyPermission };
