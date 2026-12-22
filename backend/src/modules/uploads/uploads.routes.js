'use strict';

const express = require('express');
const { requireOwner } = require('../../middleware/auth');
const { uploadImage } = require('./uploads.config');
const controller = require('./uploads.controller');

/** Owner only: POST /owner/uploads (multipart "image"), DELETE /owner/uploads/:filename */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.post('/', uploadImage, controller.uploadImage);
ownerRouter.delete('/:filename', controller.deleteImage);

module.exports = { ownerRouter };
