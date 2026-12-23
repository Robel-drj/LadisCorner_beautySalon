'use strict';

const { badRequest, conflict, notFound } = require('../../shared/errors');
const repository = require('./branches.repository');

const listPublic = () => repository.listBranches();
const listOwner = () => repository.listBranches({ includeInactive: true });

async function getBranch(id) {
  const branch = await repository.getBranchById(id);
  if (!branch) throw notFound('Branch not found.');
  return branch;
}

/** Accept `active` as an alias for `isActive`; drop the client temp id. */
function normalize(data) {
  const { id, active, ...fields } = data;
  if (fields.isActive === undefined && active !== undefined) fields.isActive = active;
  return fields;
}

async function createBranch(data) {
  const fields = normalize(data);
  if (fields.isActive === undefined) fields.isActive = true;
  return repository.createBranch(fields);
}

async function updateBranch(id, data) {
  const branch = await repository.updateBranch(id, normalize(data));
  if (!branch) throw notFound('Branch not found.');
  return branch;
}

async function deleteBranch(id) {
  const branch = await repository.getBranchById(id);
  if (!branch) throw notFound('Branch not found.');
  const usage = await repository.getBranchUsage(id);
  if (usage.workers > 0 || usage.bookings > 0) {
    throw conflict(
      `Cannot delete ${branch.name}: ${usage.workers} worker(s) and `
      + `${usage.bookings} booking(s) still use it. Move them to another `
      + 'branch first, or set the branch inactive instead.',
    );
  }
  try {
    await repository.deleteBranch(id);
  } catch (err) {
    // A worker/booking was attached between the check and the delete.
    if (err.code === '23503') {
      throw conflict(`Cannot delete ${branch.name}: workers or bookings still use it.`);
    }
    throw err;
  }
  return { ok: true, id: String(id) };
}

// ---- Shared helpers for workers/bookings ---------------------------------

/** Branch 1's id, used when a worker is created without a branchId. */
async function defaultBranchId(db) {
  const branch = await repository.getFirstBranch(db);
  if (!branch) {
    throw badRequest('No branch exists yet. Create a branch first.');
  }
  return Number(branch.id);
}

/** Validate that a branchId exists; returns the branch. */
async function requireBranch(branchId, db) {
  const branch = await repository.getBranchById(branchId, db);
  if (!branch) throw badRequest('Selected branch does not exist.');
  return branch;
}

/** Validate that a branchId exists and is active; returns the branch. */
async function requireActiveBranch(branchId, db) {
  const branch = await requireBranch(branchId, db);
  if (!branch.isActive) throw badRequest('Selected branch is not available.');
  return branch;
}

module.exports = {
  listPublic, listOwner, getBranch, createBranch, updateBranch, deleteBranch,
  defaultBranchId, requireBranch, requireActiveBranch,
};
