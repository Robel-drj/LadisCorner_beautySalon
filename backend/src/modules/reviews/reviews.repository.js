'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, customer_name AS name, service_name AS service, rating, comment AS text,
  is_published AS published, sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const FIELD_MAP = {
  name: 'customer_name', service: 'service_name', rating: 'rating',
  text: 'comment', published: 'is_published', sortOrder: 'sort_order',
};

function serialize(row) {
  return row ? { ...row, id: idToString(row.id), rating: Number(row.rating) } : null;
}

async function listReviews({ includeUnpublished = false } = {}) {
  const where = includeUnpublished ? '' : 'WHERE is_published = true';
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM reviews ${where} ORDER BY sort_order, created_at DESC, id DESC`,
  );
  return rows.map(serialize);
}

async function createReview(data) {
  return serialize(await insertRow({ query }, 'reviews', FIELD_MAP, data, COLUMNS));
}

async function updateReview(id, data) {
  return serialize(await updateRowById({ query }, 'reviews', id, FIELD_MAP, data, COLUMNS));
}

async function deleteReview(id) {
  const { rowCount } = await query('DELETE FROM reviews WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { listReviews, createReview, updateReview, deleteReview };
