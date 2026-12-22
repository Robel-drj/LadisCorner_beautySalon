'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { z, idParam } = require('../../shared/validation');
const { createGallerySchema, updateGallerySchema, listGalleryQuerySchema } = require('./gallery.validation');
const controller = require('./gallery.controller');

const paramsSchema = z.object({ id: idParam });

const publicRouter = express.Router();
publicRouter.get('/', validate({ query: listGalleryQuerySchema }), controller.listPublic);
publicRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);

const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', validate({ query: listGalleryQuerySchema }), controller.listOwner);
ownerRouter.post('/', validate({ body: createGallerySchema }), controller.create);
ownerRouter.get('/:id', validate({ params: paramsSchema }), controller.getOne);
ownerRouter.put('/:id', validate({ params: paramsSchema, body: updateGallerySchema }), controller.update);
ownerRouter.patch('/:id', validate({ params: paramsSchema, body: updateGallerySchema }), controller.update);
ownerRouter.delete('/:id', validate({ params: paramsSchema }), controller.remove);

module.exports = { publicRouter, ownerRouter };
