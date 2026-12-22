'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./auth.service');

const login = asyncHandler(async (req, res) => {
  res.json(await service.login(req.body));
});

const me = asyncHandler(async (req, res) => {
  res.json(await service.me(req.owner.id));
});

module.exports = { login, me };
