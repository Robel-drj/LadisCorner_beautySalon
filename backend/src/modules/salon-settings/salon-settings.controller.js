'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./salon-settings.service');

const getSettings = asyncHandler(async (req, res) => res.json(await service.getSettings()));
const updateSettings = asyncHandler(async (req, res) => res.json(await service.updateSettings(req.body)));
const getTheme = asyncHandler(async (req, res) => res.json(await service.getTheme()));
const updateTheme = asyncHandler(async (req, res) => res.json(await service.updateTheme(req.body)));

module.exports = { getSettings, updateSettings, getTheme, updateTheme };
