'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./worker-ratings.service');

module.exports = {
  rate: asyncHandler(async (req, res) => res.json(await service.rateWorker(req.body))),
  ownerOverview: asyncHandler(async (req, res) => res.json(await service.ownerOverview())),
  setHidden: asyncHandler(async (req, res) => {
    res.json(await service.setHidden(req.params.id, req.body.hidden));
  }),
  remove: asyncHandler(async (req, res) => res.json(await service.deleteRating(req.params.id))),
};
