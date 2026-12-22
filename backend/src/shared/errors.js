'use strict';

class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new ApiError(400, 'BAD_REQUEST', message, details);
const unauthorized = (message = 'Login required.') => new ApiError(401, 'UNAUTHORIZED', message);
const notFound = (message = 'Not found.') => new ApiError(404, 'NOT_FOUND', message);
const conflict = (message, details) => new ApiError(409, 'CONFLICT', message, details);

module.exports = { ApiError, badRequest, unauthorized, notFound, conflict };
