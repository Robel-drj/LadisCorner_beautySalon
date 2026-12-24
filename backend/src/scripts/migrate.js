'use strict';

/** Apply database/migrations/*.sql in order, once each, then run the
 * minimal bootstrap (owner + blank settings row only when missing).
 * Safe to re-run; existing owner data is never changed. */
const { pool, withTransaction } = require('../config/db');
const { listSqlFiles } = require('./sqlFiles');
const env = require('../config/env');
const { ensureMinimalBootstrap } = require('./bootstrap');

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  const { rows } = await pool.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((row) => row.name));

  for (const file of await listSqlFiles('migrations')) {
    if (applied.has(file.name)) {
      console.log(`skip    ${file.name} (already applied)`);
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    await withTransaction(async (client) => {
      await client.query(file.sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file.name]);
    });
    console.log(`applied ${file.name}`);
  }
  const boot = await ensureMinimalBootstrap(pool, env.owner);
  console.log(boot.settingsCreated
    ? 'bootstrap blank salon settings created'
    : 'bootstrap salon settings already exist (unchanged)');
  console.log(boot.ownerCreated
    ? `bootstrap owner "${env.owner.username}" created from environment`
    : 'bootstrap owner already exists (unchanged)');
  console.log('Migrations complete.');
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
