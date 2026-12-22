'use strict';

const { Pool, types } = require('pg');
const env = require('./env');

// Return DATE columns as 'YYYY-MM-DD' strings instead of JS Date objects,
// and NUMERIC columns as numbers (prices/ratings are small).
types.setTypeParser(1082, (value) => value);
types.setTypeParser(1700, (value) => (value === null ? null : Number(value)));

const pool = new Pool(
  env.databaseUrl
    ? {
        connectionString: env.databaseUrl,
        ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
      }
    : {
        host: process.env.PGHOST || 'localhost',
        port: Number(process.env.PGPORT) || 5432,
        database: process.env.PGDATABASE || 'beauty_salon',
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || undefined,
        ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
      },
);

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

function query(text, params) {
  return pool.query(text, params);
}

/** Run `fn(client)` inside a transaction; commits on success, rolls back on error. */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
