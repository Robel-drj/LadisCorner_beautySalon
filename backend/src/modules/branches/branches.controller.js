'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./branches.service');

module.exports = {
  listPublic: asyncHandler(async (req, res) => res.json(await service.listPublic())),
  listOwner: asyncHandler(async (req, res) => res.json(await service.listOwner())),
  getOne: asyncHandler(async (req, res) => res.json(await service.getBranch(req.params.id))),
  create: asyncHandler(async (req, res) => res.status(201).json(await service.createBranch(req.body))),
  update: asyncHandler(async (req, res) => res.json(await service.updateBranch(req.params.id, req.body))),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteBranch(req.params.id))),
};
