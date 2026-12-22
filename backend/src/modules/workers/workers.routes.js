'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { z, idParam } = require('../../shared/validation');
const { createWorkerSchema, updateWorkerSchema } = require('./workers.validation');
const controller = require('./workers.controller');

const paramsSchema = z.object({ id: idParam });

const publicRouter = express.Router();
publicRouter.get('/', controller.listPublic);
publicRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);

const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', controller.listOwner);
ownerRouter.post('/', validate({ body: createWorkerSchema }), controller.create);
ownerRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);
ownerRouter.put('/:id', validate({ params: paramsSchema, body: updateWorkerSchema }), controller.update);
ownerRouter.patch('/:id', validate({ params: paramsSchema, body: updateWorkerSchema }), controller.update);
ownerRouter.delete('/:id', validate({ params: paramsSchema }), controller.remove);

module.exports = { publicRouter, ownerRouter };
