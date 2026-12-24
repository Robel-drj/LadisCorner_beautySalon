'use strict';

/**
 * Minimal production bootstrap, run by migrate.js after migrations.
 *
 * Fresh database: creates only the owner account (from OWNER_* env,
 * password stored as a bcrypt hash) and one blank salon_settings row
 * carrying the real salon name. No services, workers, branches,
 * gallery, reviews, FAQs, prices, pictures or other client facts are
 * inserted; the owner adds real content from the dashboard.
 *
 * Existing database: if an owner and/or the settings row already
 * exist they are left completely untouched, so owner edits, bookings
 * and pictures survive every redeploy. The owner password is never
 * reset by bootstrap.
 */
const bcrypt = require('bcryptjs');

async function ensureMinimalBootstrap(db, owner, hashPassword) {
  const hash = hashPassword || ((password) => bcrypt.hash(password, 12));
  const result = { settingsCreated: false, ownerCreated: false };

  const settings = await db.query(
    `INSERT INTO salon_settings (id, name)
     VALUES (1, 'Hilina Beauty Salon and Spa')
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
  );
  result.settingsCreated = settings.rows.length > 0;

  const existingOwner = await db.query('SELECT id FROM owners LIMIT 1');
  if (existingOwner.rows.length === 0) {
    if (!owner || !owner.password) {
      throw new Error(
        'OWNER_PASSWORD is not set. Set OWNER_USERNAME / OWNER_EMAIL / '
        + 'OWNER_PASSWORD in the backend environment, then run npm run migrate again.',
      );
    }
    const passwordHash = await hash(owner.password);
    const inserted = await db.query(
      `INSERT INTO owners (username, email, name, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING
       RETURNING id`,
      [owner.username, owner.email, owner.name, passwordHash],
    );
    result.ownerCreated = inserted.rows.length > 0;
  }
  return result;
}

module.exports = { ensureMinimalBootstrap };
