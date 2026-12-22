'use strict';

const { notFound } = require('../../shared/errors');
const repository = require('./reviews.repository');

const listPublic = () => repository.listReviews();
const listOwner = () => repository.listReviews({ includeUnpublished: true });

async function createReview(data) {
  const { id, ...fields } = data;
  return repository.createReview(fields);
}

async function updateReview(id, data) {
  const { id: _ignored, ...fields } = data;
  const review = await repository.updateReview(id, fields);
  if (!review) throw notFound('Review not found.');
  return review;
}

async function deleteReview(id) {
  if (!(await repository.deleteReview(id))) throw notFound('Review not found.');
  return { ok: true, id: String(id) };
}

module.exports = { listPublic, listOwner, createReview, updateReview, deleteReview };
