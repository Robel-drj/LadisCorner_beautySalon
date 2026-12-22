'use strict';

const { notFound } = require('../../shared/errors');
const repository = require('./faqs.repository');

const listPublic = () => repository.listFaqs();
const listOwner = () => repository.listFaqs({ includeUnpublished: true });

async function createFaq(data) {
  const { id, ...fields } = data;
  return repository.createFaq(fields);
}

async function updateFaq(id, data) {
  const { id: _ignored, ...fields } = data;
  const faq = await repository.updateFaq(id, fields);
  if (!faq) throw notFound('FAQ not found.');
  return faq;
}

async function deleteFaq(id) {
  if (!(await repository.deleteFaq(id))) throw notFound('FAQ not found.');
  return { ok: true, id: String(id) };
}

module.exports = { listPublic, listOwner, createFaq, updateFaq, deleteFaq };
