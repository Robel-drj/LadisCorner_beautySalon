'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./faqs.service');

module.exports = {
  listPublic: asyncHandler(async (req, res) => res.json(await service.listPublic())),
  listOwner: asyncHandler(async (req, res) => res.json(await service.listOwner())),
  create: asyncHandler(async (req, res) => res.status(201).json(await service.createFaq(req.body))),
  update: asyncHandler(async (req, res) => res.json(await service.updateFaq(req.params.id, req.body))),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteFaq(req.params.id))),
};
