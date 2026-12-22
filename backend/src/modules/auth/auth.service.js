'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const { unauthorized } = require('../../shared/errors');
const { idToString } = require('../../shared/utils');
const repository = require('./auth.repository');

// Compared against when the account does not exist, so response timing
// does not reveal whether a username is real.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function publicOwner(owner) {
  return {
    id: idToString(owner.id),
    username: owner.username,
    email: owner.email,
    name: owner.name,
  };
}

/** Login accepts a username (frontend) or an email (API clients). */
async function login({ username, email, password }) {
  const loginName = (username || email || '').trim();
  const owner = await repository.findOwnerByLogin(loginName);
  const passwordOk = await bcrypt.compare(password, owner ? owner.passwordHash : DUMMY_HASH);
  if (!owner || !passwordOk) {
    throw unauthorized('Wrong username or password.');
  }
  const token = jwt.sign(
    { sub: String(owner.id), username: owner.username, email: owner.email, role: 'owner' },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
  return { token, owner: publicOwner(owner) };
}

async function me(ownerId) {
  const owner = await repository.findOwnerById(ownerId);
  if (!owner) throw unauthorized('Owner account no longer exists.');
  return publicOwner(owner);
}

module.exports = { login, me };
