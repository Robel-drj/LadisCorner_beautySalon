'use strict';

const { notFound } = require('../../shared/errors');
const repository = require('./gallery.repository');

const listPublic = (query) => repository.listGallery({ category: query.category });
const listOwner = (query) => repository.listGallery({ includeInactive: true, category: query.category });

async function getGalleryItem(id) {
  const item = await repository.getGalleryItemById(id);
  if (!item) throw notFound('Gallery item not found.');
  return item;
}

async function createGalleryItem(data) {
  const { id, ...fields } = data;
  return repository.createGalleryItem(fields);
}

async function updateGalleryItem(id, data) {
  const { id: _ignored, ...fields } = data;
  const item = await repository.updateGalleryItem(id, fields);
  if (!item) throw notFound('Gallery item not found.');
  return item;
}

async function deleteGalleryItem(id) {
  if (!(await repository.deleteGalleryItem(id))) throw notFound('Gallery item not found.');
  return { ok: true, id: String(id) };
}

module.exports = { listPublic, listOwner, getGalleryItem, createGalleryItem, updateGalleryItem, deleteGalleryItem };
