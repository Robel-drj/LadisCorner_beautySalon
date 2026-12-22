'use strict';

const fs = require('fs/promises');
const path = require('path');
const env = require('../../config/env');
const asyncHandler = require('../../middleware/asyncHandler');
const { badRequest, notFound } = require('../../shared/errors');

const uploadImage = asyncHandler(async (req, res) => {
  const file = (req.files && (req.files.image || req.files.file) || [])[0];
  if (!file) {
    throw badRequest('No image received. Send multipart/form-data with an "image" file field.');
  }
  const relativePath = `/uploads/${file.filename}`;
  res.status(201).json({
    url: `${req.protocol}://${req.get('host')}${relativePath}`,
    path: relativePath,
    imageUrl: relativePath,
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  });
});

const deleteImage = asyncHandler(async (req, res) => {
  // Basename only, so "../" can never escape the uploads folder.
  const filename = path.basename(req.params.filename);
  try {
    await fs.unlink(path.join(env.uploadDir, filename));
  } catch (err) {
    if (err.code === 'ENOENT') throw notFound('Uploaded file not found.');
    throw err;
  }
  res.json({ ok: true, filename });
});

module.exports = { uploadImage, deleteImage };
