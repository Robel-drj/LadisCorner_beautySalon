'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../../config/env');
const { badRequest } = require('../../shared/errors');

const ALLOWED = new Map([
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['image/webp', ['.webp']],
  ['image/gif', ['.gif']],
]);

const CANONICAL_EXTENSION = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

function makeFilename(file) {
  const ext = CANONICAL_EXTENSION.get(file.mimetype)
    || path.extname(file.originalname).toLowerCase();
  return `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
}

// Production and any attempted Cloudinary setup use memory storage. This
// prevents a silent write to Render's temporary disk when storage settings
// are missing or incomplete; the controller returns a clear config error.
// Plain local development without Cloudinary values keeps the disk fallback.
const useMemoryStorage = env.isProduction
  || env.cloudinary.configured
  || env.cloudinary.partiallyConfigured;

let storage;
if (useMemoryStorage) {
  storage = multer.memoryStorage();
} else {
  fs.mkdirSync(env.uploadDir, { recursive: true });
  storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, env.uploadDir),
    filename: (req, file, cb) => cb(null, makeFilename(file)),
  });
}

function fileFilter(req, file, cb) {
  const extensions = ALLOWED.get(file.mimetype);
  const ext = path.extname(file.originalname).toLowerCase();
  if (!extensions || !extensions.includes(ext)) {
    return cb(badRequest('Only JPEG, PNG, WebP or GIF images may be uploaded.'));
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.maxUploadBytes, files: 1 },
});

/** Accept the file under either the "image" or the "file" form field. */
const uploadImage = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);

module.exports = { uploadImage, ALLOWED, makeFilename, useMemoryStorage };
