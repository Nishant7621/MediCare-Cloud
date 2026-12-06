const { BadRequestError } = require('../utils/errors');

const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const details = result.error.issues.map((issue) => issue.message).join('; ');
    return next(new BadRequestError(details || 'Validation failed'));
  }
  req.body = result.data;
  return next();
};

module.exports = {
  validateBody
};
