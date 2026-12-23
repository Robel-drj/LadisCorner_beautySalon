'use strict';

const express = require('express');
const { requireOwner } = require('../../middleware/auth');
const { uploadImage } = require('./uploads.config');
const controller = require('./uploads.controller');

/**
 * Owner only: POST /owner/uploads (multipart "image").
 * DELETE accepts a filename, Cloudinary public ID, or URL-encoded
 * Cloudinary secure_url (with optional #focus fragment) after /owner/uploads/.
 */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.post('/', uploadImage, controller.uploadImage);
ownerRouter.delete('/*', controller.deleteImage);

module.exports = { ownerRouter };
