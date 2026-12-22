'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, title, category, image_url AS "imageUrl", caption,
  is_active AS active, sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const FIELD_MAP = {
  title: 'title', category: 'category', imageUrl: 'image_url',
  caption: 'caption', active: 'is_active', sortOrder: 'sort_order',
};

function serialize(row) {
  return row ? { ...row, id: idToString(row.id) } : null;
}

async function listGallery({ includeInactive = false, category } = {}) {
  const conditions = [];
  const params = [];
  if (!includeInactive) conditions.push('is_active = true');
  if (category) { params.push(category); conditions.push(`category = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM gallery_items ${where} ORDER BY sort_order, id`, params,
  );
  return rows.map(serialize);
}

async function getGalleryItemById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM gallery_items WHERE id = $1`, [id]);
  return serialize(rows[0]);
}

async function createGalleryItem(data) {
  return serialize(await insertRow({ query }, 'gallery_items', FIELD_MAP, data, COLUMNS));
}

async function updateGalleryItem(id, data) {
  return serialize(await updateRowById({ query }, 'gallery_items', id, FIELD_MAP, data, COLUMNS));
}

async function deleteGalleryItem(id) {
  const { rowCount } = await query('DELETE FROM gallery_items WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  listGallery, getGalleryItemById, createGalleryItem, updateGalleryItem, deleteGalleryItem,
};
