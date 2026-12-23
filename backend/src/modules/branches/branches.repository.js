'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, name, location, phone, hours,
  map_url AS "mapUrl", map_query AS "mapQuery",
  is_active AS "isActive", sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const FIELD_MAP = {
  name: 'name', location: 'location', phone: 'phone', hours: 'hours',
  mapUrl: 'map_url', mapQuery: 'map_query',
  isActive: 'is_active', sortOrder: 'sort_order',
};

function serialize(row) {
  if (!row) return null;
  return {
    ...row,
    id: idToString(row.id),
    isActive: Boolean(row.isActive),
    sortOrder: Number(row.sortOrder || 0),
  };
}

async function listBranches({ includeInactive = false } = {}, db = { query }) {
  const where = includeInactive ? '' : 'WHERE is_active = true';
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM branches ${where} ORDER BY sort_order, id`,
  );
  return rows.map(serialize);
}

async function getBranchById(id, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM branches WHERE id = $1`, [id],
  );
  return serialize(rows[0]);
}

/** Branch 1: the first branch by sort order, then id (active or not). */
async function getFirstBranch(db = { query }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM branches ORDER BY sort_order, id LIMIT 1`,
  );
  return serialize(rows[0]);
}

/** How many workers/bookings still point at this branch. */
async function getBranchUsage(id, db = { query }) {
  const { rows } = await db.query(
    `SELECT
       (SELECT COUNT(*)::int FROM workers  WHERE branch_id = $1) AS workers,
       (SELECT COUNT(*)::int FROM bookings WHERE branch_id = $1) AS bookings`,
    [id],
  );
  return { workers: rows[0].workers, bookings: rows[0].bookings };
}

async function createBranch(data) {
  return serialize(await insertRow({ query }, 'branches', FIELD_MAP, data, COLUMNS));
}

async function updateBranch(id, data) {
  return serialize(await updateRowById({ query }, 'branches', id, FIELD_MAP, data, COLUMNS));
}

async function deleteBranch(id) {
  const { rowCount } = await query('DELETE FROM branches WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  serialize, listBranches, getBranchById, getFirstBranch, getBranchUsage,
  createBranch, updateBranch, deleteBranch,
};
