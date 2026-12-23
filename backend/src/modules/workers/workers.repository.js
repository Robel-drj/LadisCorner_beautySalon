'use strict';

const { query, withTransaction } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, name, role, specialties, bio, rating, image_url AS "imageUrl",
  branch_id AS "branchId",
  is_active AS active, sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const SELECT_COLUMNS = `${COLUMNS},
  (SELECT b.name FROM branches b WHERE b.id = workers.branch_id) AS "branchName",
  COALESCE((SELECT array_agg(ws.service_id ORDER BY ws.service_id)
              FROM worker_services ws WHERE ws.worker_id = workers.id),
           ARRAY[]::bigint[]) AS "serviceIds",
  COALESCE((SELECT ROUND(AVG(wr.stars)::numeric, 1) FROM worker_ratings wr
             WHERE wr.worker_id = workers.id AND wr.is_hidden = false), 0) AS "ratingAverage",
  (SELECT COUNT(*)::int FROM worker_ratings wr
    WHERE wr.worker_id = workers.id AND wr.is_hidden = false) AS "ratingCount"`;

const FIELD_MAP = {
  name: 'name', role: 'role', specialties: 'specialties', bio: 'bio',
  rating: 'rating', imageUrl: 'image_url', active: 'is_active', sortOrder: 'sort_order',
  branchId: 'branch_id',
};

function serialize(row) {
  if (!row) return null;
  return {
    ...row,
    id: idToString(row.id),
    branchId: idToString(row.branchId),
    branchName: row.branchName ?? null,
    rating: Number(row.rating),
    ratingAverage: Number(row.ratingAverage || 0),
    ratingCount: Number(row.ratingCount || 0),
    specialties: row.specialties || [],
    serviceIds: (row.serviceIds || []).map(idToString),
  };
}

async function listWorkers({ includeInactive = false } = {}) {
  const where = includeInactive ? '' : 'WHERE is_active = true';
  const { rows } = await query(
    `SELECT ${SELECT_COLUMNS} FROM workers ${where} ORDER BY sort_order, id`,
  );
  return rows.map(serialize);
}

async function getWorkerById(id, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${SELECT_COLUMNS} FROM workers WHERE id = $1`, [id],
  );
  return serialize(rows[0]);
}

async function setWorkerServices(client, workerId, serviceIds) {
  await client.query('DELETE FROM worker_services WHERE worker_id = $1', [workerId]);
  for (const serviceId of serviceIds) {
    await client.query(
      'INSERT INTO worker_services (worker_id, service_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [workerId, serviceId],
    );
  }
}

async function createWorker({ serviceIds, ...data }) {
  const worker = await withTransaction(async (client) => {
    const row = await insertRow(client, 'workers', FIELD_MAP, data, COLUMNS);
    if (serviceIds) await setWorkerServices(client, row.id, serviceIds);
    return row;
  });
  return getWorkerById(worker.id);
}

async function updateWorker(id, { serviceIds, ...data }) {
  const worker = await withTransaction(async (client) => {
    const row = await updateRowById(client, 'workers', id, FIELD_MAP, data, COLUMNS);
    if (row && serviceIds) await setWorkerServices(client, id, serviceIds);
    return row;
  });
  return worker ? getWorkerById(id) : null;
}

async function deleteWorker(id) {
  const { rowCount } = await query('DELETE FROM workers WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { listWorkers, getWorkerById, createWorker, updateWorker, deleteWorker, serialize };
