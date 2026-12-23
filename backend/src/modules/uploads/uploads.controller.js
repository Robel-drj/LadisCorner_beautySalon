'use strict';

const fs = require('fs/promises');
const path = require('path');
const env = require('../../config/env');
const asyncHandler = require('../../middleware/asyncHandler');
const { ApiError, badRequest, notFound } = require('../../shared/errors');
const { makeFilename } = require('./uploads.config');
const { createCloudinaryStorage } = require('./uploads.storage');

function storageNotConfiguredError() {
  return new ApiError(503, 'STORAGE_NOT_CONFIGURED',
    'Permanent picture storage is not configured. Set CLOUDINARY_CLOUD_NAME, '
    + 'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the backend, then '
    + 'redeploy. The picture was not saved to temporary disk.');
}

const uploadImage = asyncHandler(async (req, res) => {
  const file = (req.files && (req.files.image || req.files.file) || [])[0];
  if (!file) {
    throw badRequest('No image received. Send multipart/form-data with an "image" file field.');
  }

  if (env.cloudinary.configured) {
    if (!file.buffer) {
      throw new ApiError(500, 'STORAGE_UPLOAD_FAILED',
        'Uploaded picture was not available in memory for Cloudinary.');
    }
    const filename = makeFilename(file);
    const storage = createCloudinaryStorage(env.cloudinary);
    const saved = await storage.upload({
      filename,
      buffer: file.buffer,
      contentType: file.mimetype,
    });
    return res.status(201).json({
      // Frontend stores imageUrl (falling back to path/url), then appends
      // #focus=x,y,zoom. All three are Cloudinary's permanent secure_url.
      url: saved.secureUrl,
      path: saved.secureUrl,
      imageUrl: saved.secureUrl,
      filename,
      publicId: saved.publicId,
      assetId: saved.assetId,
      folder: env.cloudinary.folder,
      storage: 'cloudinary',
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: saved.bytes || file.size,
      width: saved.width,
      height: saved.height,
    });
  }

  // Never pretend a production upload is permanent by using Render disk.
  // Partial Cloudinary settings also fail clearly in local development.
  if (env.isProduction || env.cloudinary.partiallyConfigured) {
    throw storageNotConfiguredError();
  }

  const relativePath = `/uploads/${file.filename}`;
  return res.status(201).json({
    url: `${req.protocol}://${req.get('host')}${relativePath}`,
    path: relativePath,
    imageUrl: relativePath,
    filename: file.filename,
    storage: 'local',
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  });
});

async function deleteLocal(filename) {
  // Basename only, so "../" can never escape the uploads folder.
  const safeFilename = path.basename(String(filename || '').split('#')[0]);
  if (!safeFilename) throw badRequest('Uploaded picture filename is required.');
  try {
    await fs.unlink(path.join(env.uploadDir, safeFilename));
  } catch (err) {
    if (err.code === 'ENOENT') throw notFound('Uploaded file not found.');
    throw err;
  }
  return safeFilename;
}

const deleteImage = asyncHandler(async (req, res) => {
  const input = req.params[0] || req.params.filename
    || req.body?.url || req.body?.imageUrl || req.body?.path || req.body?.publicId
    || req.query?.url || req.query?.imageUrl || req.query?.path || req.query?.publicId;
  if (!input) throw badRequest('Uploaded picture filename, public ID or URL is required.');

  const looksLocal = String(input).startsWith('/uploads/')
    || (!env.cloudinary.configured && !/^https?:\/\//i.test(String(input)));

  if (env.cloudinary.configured && !looksLocal) {
    const storage = createCloudinaryStorage(env.cloudinary);
    try {
      const publicId = await storage.remove(input);
      return res.json({
        ok: true,
        filename: path.basename(publicId),
        publicId,
        folder: env.cloudinary.folder,
        storage: 'cloudinary',
      });
    } catch (err) {
      // A plain legacy filename may still exist on local disk. URLs and
      // folder/public-id paths are never reinterpreted as local files.
      if (err.status !== 404 || String(input).includes('/')) throw err;
    }
  }

  if (env.cloudinary.partiallyConfigured && /^https?:\/\//i.test(String(input))) {
    throw storageNotConfiguredError();
  }

  const filename = await deleteLocal(input);
  return res.json({ ok: true, filename, storage: 'local' });
});

module.exports = { uploadImage, deleteImage };
