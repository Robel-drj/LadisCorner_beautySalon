'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../../config/env');
const { badRequest } = require('../../shared/errors');

fs.mkdirSync(env.uploadDir, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['image/webp', ['.webp']],
  ['image/gif', ['.gif']],
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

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

module.exports = { uploadImage, ALLOWED };
