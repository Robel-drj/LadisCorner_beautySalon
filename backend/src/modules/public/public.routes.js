'use strict';

const express = require('express');
const asyncHandler = require('../../middleware/asyncHandler');
const { getSiteContent } = require('./public.service');

const router = express.Router();

// GET /api/site and GET /api/public/site
router.get('/site', asyncHandler(async (req, res) => res.json(await getSiteContent())));

module.exports = router;
