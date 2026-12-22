'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { unauthorized } = require('../shared/errors');

/** Require a valid owner JWT: Authorization: Bearer <token>. */
function requireOwner(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(unauthorized('Owner login required. Send Authorization: Bearer <token>.'));
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.role !== 'owner') return next(unauthorized('Owner access only.'));
    req.owner = { id: payload.sub, username: payload.username, email: payload.email };
    return next();
  } catch {
    return next(unauthorized('Invalid or expired login token. Please log in again.'));
  }
}

module.exports = { requireOwner };
