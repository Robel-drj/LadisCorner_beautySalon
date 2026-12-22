'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  id, question, answer, is_published AS published, sort_order AS "sortOrder",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const FIELD_MAP = {
  question: 'question', answer: 'answer',
  published: 'is_published', sortOrder: 'sort_order',
};

function serialize(row) {
  return row ? { ...row, id: idToString(row.id) } : null;
}

async function listFaqs({ includeUnpublished = false } = {}) {
  const where = includeUnpublished ? '' : 'WHERE is_published = true';
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM faqs ${where} ORDER BY sort_order, id`,
  );
  return rows.map(serialize);
}

async function createFaq(data) {
  return serialize(await insertRow({ query }, 'faqs', FIELD_MAP, data, COLUMNS));
}

async function updateFaq(id, data) {
  return serialize(await updateRowById({ query }, 'faqs', id, FIELD_MAP, data, COLUMNS));
}

async function deleteFaq(id) {
  const { rowCount } = await query('DELETE FROM faqs WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { listFaqs, createFaq, updateFaq, deleteFaq };
