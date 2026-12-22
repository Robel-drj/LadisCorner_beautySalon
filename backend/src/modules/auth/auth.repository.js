'use strict';

const { query } = require('../../config/db');

async function findOwnerByLogin(login) {
  const { rows } = await query(
    `SELECT id, username, email, name, password_hash AS "passwordHash"
       FROM owners
      WHERE lower(username) = lower($1) OR lower(email) = lower($1)
      LIMIT 1`,
    [login],
  );
  return rows[0] || null;
}

async function findOwnerById(id) {
  const { rows } = await query(
    'SELECT id, username, email, name FROM owners WHERE id = $1',
    [id],
  );
  return rows[0] || null;
}

module.exports = { findOwnerByLogin, findOwnerById };
