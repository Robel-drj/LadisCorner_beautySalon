'use strict';

const crypto = require('crypto');

/** Strip spaces/dashes/brackets so '+251 911 234 567' matches '+251911234567'. */
function normalizePhone(phone) {
  return String(phone || '').replace(/[\s\-()]/g, '');
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no easily-confused 0/O/1/I/L

/** Human-friendly booking code, e.g. 'LUL-7K4QX2'. */
function generateBookingCode(prefix = 'LUL') {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return `${prefix}-${suffix}`;
}

/** Normalise a status coming from clients: 'no_show' / 'No Show' -> 'no-show'. */
function normalizeStatus(status) {
  return String(status || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/** IDs are stored as integers but always sent to the frontend as strings. */
function idToString(value) {
  return value === null || value === undefined ? value : String(value);
}

/** Parse an id that must be a positive integer; returns null for 'any'/junk. */
function parseId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { normalizePhone, generateBookingCode, normalizeStatus, idToString, parseId };
