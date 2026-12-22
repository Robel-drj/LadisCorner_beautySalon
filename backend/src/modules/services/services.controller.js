'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./services.service');

module.exports = {
  listPublic: asyncHandler(async (req, res) => res.json(await service.listPublic(req.query))),
  listOwner: asyncHandler(async (req, res) => res.json(await service.listOwner(req.query))),
  getOne: asyncHandler(async (req, res) => res.json(await service.getService(req.params.id))),
  create: asyncHandler(async (req, res) => res.status(201).json(await service.createService(req.body))),
  update: asyncHandler(async (req, res) => res.json(await service.updateService(req.params.id, req.body))),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteService(req.params.id))),
};
