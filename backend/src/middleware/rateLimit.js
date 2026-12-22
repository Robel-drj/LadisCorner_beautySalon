'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

function makeLimiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (req, res) => res.status(429).json({
      error: { code: 'RATE_LIMITED', message },
    }),
  });
}

module.exports = {
  apiLimiter: makeLimiter(15 * 60 * 1000, 600, 'Too many requests. Please wait and try again.'),
  authLimiter: makeLimiter(15 * 60 * 1000, 20, 'Too many login attempts. Please wait and try again.'),
  bookingLimiter: makeLimiter(15 * 60 * 1000, 30, 'Too many booking attempts. Please wait and try again.'),
  ratingLimiter: makeLimiter(15 * 60 * 1000, 20, 'Too many rating attempts. Please wait and try again.'),
};
