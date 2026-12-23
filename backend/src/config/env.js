'use strict';

const path = require('path');
const { cloudinaryConfig } = require('../modules/uploads/uploads.storage');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production.');
}
if (isProduction && !(process.env.DATABASE_URL || process.env.PGDATABASE)) {
  throw new Error('DATABASE_URL (or PGDATABASE/PGUSER/PGPASSWORD) must be set in production.');
}

const backendRoot = path.join(__dirname, '..', '..');
const uploadDirValue = process.env.UPLOAD_DIR || 'uploads';

module.exports = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL || null,
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:4200,http://127.0.0.1:4200')
    .split(',').map((origin) => origin.trim()).filter(Boolean),
  salonTimezone: process.env.SALON_TIMEZONE || 'Africa/Addis_Ababa',
  uploadDir: path.isAbsolute(uploadDirValue)
    ? uploadDirValue
    : path.join(backendRoot, uploadDirValue),
  maxUploadBytes: (Number(process.env.MAX_UPLOAD_MB) || 5) * 1024 * 1024,
  // Permanent owner-picture storage. The API secret stays backend-only.
  cloudinary: cloudinaryConfig(process.env),
  trustProxy: process.env.TRUST_PROXY === 'true',
  owner: {
    username: process.env.OWNER_USERNAME || 'owner',
    email: process.env.OWNER_EMAIL || null,
    name: process.env.OWNER_NAME || 'Salon Owner',
    password: process.env.OWNER_PASSWORD || null,
  },
};
