const { ForbiddenError, UnauthorizedError } = require('../utils/errors');

const requireRole = (...allowedRoles) => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Access denied: role '${req.user.role}' is not permitted to access this resource`
        )
      );
    }

    return next();
  };
};

module.exports = {
  requireRole
};
