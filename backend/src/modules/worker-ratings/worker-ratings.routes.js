'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { ratingLimiter } = require('../../middleware/rateLimit');
const { z, idParam } = require('../../shared/validation');
const { createRatingSchema, hideRatingSchema } = require('./worker-ratings.validation');
const controller = require('./worker-ratings.controller');

const paramsSchema = z.object({ id: idParam });

/** Public: POST /api/worker-ratings */
const publicRouter = express.Router();
publicRouter.post('/', ratingLimiter, validate({ body: createRatingSchema }), controller.rate);

/** Owner: /api/owner/worker-ratings */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', controller.ownerOverview);
ownerRouter.patch('/:id/hide', validate({ params: paramsSchema, body: hideRatingSchema }), controller.setHidden);
ownerRouter.delete('/:id', validate({ params: paramsSchema }), controller.remove);

module.exports = { publicRouter, ownerRouter };
