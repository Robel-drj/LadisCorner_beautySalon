'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, name, slug, category, description, price, currency,
  duration_minutes AS "durationMin", image_url AS "imageUrl",
  is_active AS active, sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const FIELD_MAP = {
  name: 'name', slug: 'slug', category: 'category', description: 'description',
  price: 'price', currency: 'currency', durationMin: 'duration_minutes',
  imageUrl: 'image_url', active: 'is_active', sortOrder: 'sort_order',
};

function serialize(row) {
  return row ? { ...row, id: idToString(row.id), price: Number(row.price) } : null;
}

async function listServices({ includeInactive = false, category } = {}) {
  const conditions = [];
  const params = [];
  if (!includeInactive) conditions.push('is_active = true');
  if (category) { params.push(category); conditions.push(`category = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM services ${where} ORDER BY sort_order, id`, params,
  );
  return rows.map(serialize);
}

async function getServiceById(id, db = { query }) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM services WHERE id = $1`, [id]);
  return serialize(rows[0]);
}

async function createService(data) {
  return serialize(await insertRow({ query }, 'services', FIELD_MAP, data, COLUMNS));
}

async function updateService(id, data) {
  return serialize(await updateRowById({ query }, 'services', id, FIELD_MAP, data, COLUMNS));
}

async function deleteService(id) {
  const { rowCount } = await query('DELETE FROM services WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { listServices, getServiceById, createService, updateService, deleteService, serialize };
