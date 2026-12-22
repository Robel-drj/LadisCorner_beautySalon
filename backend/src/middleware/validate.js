'use strict';

const { badRequest } = require('../shared/errors');

/**
 * Validate req.body / req.query / req.params against zod schemas.
 * Parsed (stripped/coerced) values replace the originals.
 * Usage: validate({ body: schema, query: schema, params: schema })
 */
module.exports = function validate(schemas) {
  return (req, res, next) => {
    try {
      for (const part of ['body', 'query', 'params']) {
        if (schemas[part]) {
          const result = schemas[part].safeParse(req[part] || {});
          if (!result.success) {
            const details = result.error.issues.map((issue) => ({
              field: issue.path.join('.') || part,
              message: issue.message,
            }));
            return next(badRequest('Validation failed.', details));
          }
          req[part] = result.data;
        }
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
};
