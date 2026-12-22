'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { z, idParam } = require('../../shared/validation');
const { createReviewSchema, updateReviewSchema } = require('./reviews.validation');
const controller = require('./reviews.controller');

const paramsSchema = z.object({ id: idParam });

const publicRouter = express.Router();
publicRouter.get('/', controller.listPublic);

const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', controller.listOwner);
ownerRouter.post('/', validate({ body: createReviewSchema }), controller.create);
ownerRouter.put('/:id', validate({ params: paramsSchema, body: updateReviewSchema }), controller.update);
ownerRouter.patch('/:id', validate({ params: paramsSchema, body: updateReviewSchema }), controller.update);
ownerRouter.delete('/:id', validate({ params: paramsSchema }), controller.remove);

module.exports = { publicRouter, ownerRouter };
