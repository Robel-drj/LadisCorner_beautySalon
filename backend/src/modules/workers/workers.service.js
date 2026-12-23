'use strict';

const { badRequest, notFound } = require('../../shared/errors');
const branchesService = require('../branches/branches.service');
const repository = require('./workers.repository');

async function listPublic() {
  return repository.listWorkers();
}

async function listOwner() {
  return repository.listWorkers({ includeInactive: true });
}

async function getWorker(id) {
  const worker = await repository.getWorkerById(id);
  if (!worker) throw notFound('Worker not found.');
  return worker;
}

async function createWorker(data) {
  const { id, ...fields } = data;
  if (fields.branchId === undefined || fields.branchId === null) {
    // Default to Branch 1 (the first branch).
    fields.branchId = await branchesService.defaultBranchId();
  } else {
    await branchesService.requireBranch(fields.branchId);
  }
  return repository.createWorker(fields);
}

async function updateWorker(id, data) {
  const { id: _ignored, ...fields } = data;
  if (fields.branchId !== undefined) {
    if (fields.branchId === null) {
      throw badRequest('branchId is required: a worker must belong to a branch.');
    }
    await branchesService.requireBranch(fields.branchId);
  }
  const worker = await repository.updateWorker(id, fields);
  if (!worker) throw notFound('Worker not found.');
  return worker;
}

async function deleteWorker(id) {
  if (!(await repository.deleteWorker(id))) throw notFound('Worker not found.');
  return { ok: true, id: String(id) };
}

module.exports = { listPublic, listOwner, getWorker, createWorker, updateWorker, deleteWorker };
