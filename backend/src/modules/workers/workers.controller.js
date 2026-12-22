'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./workers.service');

module.exports = {
  listPublic: asyncHandler(async (req, res) => res.json(await service.listPublic())),
  listOwner: asyncHandler(async (req, res) => res.json(await service.listOwner())),
  getOne: asyncHandler(async (req, res) => res.json(await service.getWorker(req.params.id))),
  create: asyncHandler(async (req, res) => res.status(201).json(await service.createWorker(req.body))),
  update: asyncHandler(async (req, res) => res.json(await service.updateWorker(req.params.id, req.body))),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteWorker(req.params.id))),
};
