'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./reviews.service');

module.exports = {
  listPublic: asyncHandler(async (req, res) => res.json(await service.listPublic())),
  listOwner: asyncHandler(async (req, res) => res.json(await service.listOwner())),
  create: asyncHandler(async (req, res) => res.status(201).json(await service.createReview(req.body))),
  update: asyncHandler(async (req, res) => res.json(await service.updateReview(req.params.id, req.body))),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteReview(req.params.id))),
};
