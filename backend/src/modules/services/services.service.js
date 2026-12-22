'use strict';

const { notFound } = require('../../shared/errors');
const repository = require('./services.repository');

function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function listPublic(query) {
  return repository.listServices({ category: query.category });
}

async function listOwner(query) {
  return repository.listServices({ includeInactive: true, category: query.category });
}

async function getService(id) {
  const service = await repository.getServiceById(id);
  if (!service) throw notFound('Service not found.');
  return service;
}

async function createService(data) {
  const { id, ...fields } = data;
  if (!fields.slug) fields.slug = slugify(fields.name);
  return repository.createService(fields);
}

async function updateService(id, data) {
  const { id: _ignored, ...fields } = data;
  if (fields.name && !fields.slug) fields.slug = slugify(fields.name);
  const service = await repository.updateService(id, fields);
  if (!service) throw notFound('Service not found.');
  return service;
}

async function deleteService(id) {
  if (!(await repository.deleteService(id))) throw notFound('Service not found.');
  return { ok: true, id: String(id) };
}

module.exports = { listPublic, listOwner, getService, createService, updateService, deleteService };
