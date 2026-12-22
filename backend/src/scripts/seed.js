'use strict';

/**
 * Seed demo salon content from database/seeds/*.sql (idempotent),
 * then create/update the owner account from environment variables:
 *   OWNER_USERNAME, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD
 * The password is only ever stored as a bcrypt hash.
 */
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { pool, withTransaction } = require('../config/db');
const { listSqlFiles } = require('./sqlFiles');

async function seedOwner() {
  if (!env.owner.password) {
    throw new Error(
      'OWNER_PASSWORD is not set. Copy backend/.env.example to backend/.env, '
      + 'set OWNER_USERNAME / OWNER_EMAIL / OWNER_PASSWORD, then run npm run seed again.',
    );
  }
  const passwordHash = await bcrypt.hash(env.owner.password, 12);
  await pool.query(
    `INSERT INTO owners (username, email, name, password_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE
       SET email = EXCLUDED.email,
           name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           updated_at = now()`,
    [env.owner.username, env.owner.email, env.owner.name, passwordHash],
  );
  console.log(`owner   "${env.owner.username}" created/updated from environment.`);
}

async function seed() {
  if (!env.owner.password) {
    // Fail before touching data so the fix is obvious.
    throw new Error(
      'OWNER_PASSWORD is not set. Copy backend/.env.example to backend/.env, '
      + 'set OWNER_USERNAME / OWNER_EMAIL / OWNER_PASSWORD, then run npm run seed again.',
    );
  }
  for (const file of await listSqlFiles('seeds')) {
    // eslint-disable-next-line no-await-in-loop
    await withTransaction((client) => client.query(file.sql));
    console.log(`seeded  ${file.name}`);
  }
  await seedOwner();
  console.log('Seed complete.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
