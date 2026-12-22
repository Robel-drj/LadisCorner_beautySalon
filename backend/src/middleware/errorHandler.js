'use strict';

const env = require('../config/env');
const { ApiError } = require('../shared/errors');

function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.originalUrl}` },
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  // Multer upload problems (file too large, wrong field, ...).
  if (err && err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Image file is too large.'
      : `Upload failed: ${err.message}`;
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
  }

  // PostgreSQL constraint violations.
  if (err && err.code === '23505') { // unique_violation
    const isSlot = String(err.constraint || '').includes('active_slot');
    return res.status(409).json({
      error: {
        code: isSlot ? 'BOOKING_CONFLICT' : 'CONFLICT',
        message: isSlot
          ? 'That worker is already booked at that date and time.'
          : 'A record with the same unique value already exists.',
      },
    });
  }
  if (err && err.code === '23503') { // foreign_key_violation
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Referenced record does not exist, or this record is still used by bookings. Deactivate it instead of deleting.',
      },
    });
  }
  if (err && err.code === '23514') { // check_violation
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: 'A value is outside the allowed range.' },
    });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: 'Request body is not valid JSON.' },
    });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.isProduction ? 'Something went wrong.' : err.message,
    },
  });
}

module.exports = { notFoundHandler, errorHandler };
