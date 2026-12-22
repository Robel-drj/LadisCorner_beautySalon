'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { idParam } = require('../../shared/validation');
const { z } = require('../../shared/validation');
const {
  createServiceSchema, updateServiceSchema, listServicesQuerySchema,
} = require('./services.validation');
const controller = require('./services.controller');

const paramsSchema = z.object({ id: idParam });

const publicRouter = express.Router();
publicRouter.get('/', validate({ query: listServicesQuerySchema }), controller.listPublic);
publicRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);

const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', validate({ query: listServicesQuerySchema }), controller.listOwner);
ownerRouter.post('/', validate({ body: createServiceSchema }), controller.create);
ownerRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);
ownerRouter.put('/:id', validate({ params: paramsSchema, body: updateServiceSchema }), controller.update);
ownerRouter.patch('/:id', validate({ params: paramsSchema, body: updateServiceSchema }), controller.update);
ownerRouter.delete('/:id', validate({ params: paramsSchema }), controller.remove);

module.exports = { publicRouter, ownerRouter };
