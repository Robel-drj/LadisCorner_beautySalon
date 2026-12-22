'use strict';

/**
 * Small helpers for INSERT/UPDATE built only from internal column
 * whitelists. Values are always bound parameters ($1, $2, ...),
 * never interpolated, so this stays injection-safe.
 */

function pickColumns(fieldMap, data) {
  return Object.entries(fieldMap)
    .filter(([field]) => data[field] !== undefined)
    .map(([field, column]) => ({ column, value: data[field] }));
}

async function insertRow(db, table, fieldMap, data, returning) {
  const entries = pickColumns(fieldMap, data);
  const columns = entries.map((e) => e.column);
  const placeholders = entries.map((_, i) => `$${i + 1}`);
  const sql = `INSERT INTO ${table} (${columns.join(', ')})
               VALUES (${placeholders.join(', ')}) RETURNING ${returning}`;
  const { rows } = await db.query(sql, entries.map((e) => e.value));
  return rows[0];
}

async function updateRowById(db, table, id, fieldMap, data, returning) {
  const entries = pickColumns(fieldMap, data);
  if (entries.length === 0) {
    const { rows } = await db.query(
      `SELECT ${returning} FROM ${table} WHERE id = $1`, [id],
    );
    return rows[0] || null;
  }
  const assignments = entries.map((e, i) => `${e.column} = $${i + 1}`);
  const sql = `UPDATE ${table} SET ${assignments.join(', ')}, updated_at = now()
               WHERE id = $${entries.length + 1} RETURNING ${returning}`;
  const { rows } = await db.query(sql, [...entries.map((e) => e.value), id]);
  return rows[0] || null;
}

module.exports = { insertRow, updateRowById };
