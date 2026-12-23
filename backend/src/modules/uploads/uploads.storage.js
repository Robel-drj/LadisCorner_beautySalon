'use strict';

const crypto = require('crypto');
const { ApiError, badRequest, notFound } = require('../../shared/errors');

const CLOUD_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function cleanValue(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value) {
  return /^(change[_-]?me|your[-_].*|cloud[_-]?name|api[_-]?(key|secret))$/i.test(value);
}

function validFolder(folder) {
  return folder.split('/').every((segment) => SEGMENT_PATTERN.test(segment)
    && segment !== '.' && segment !== '..');
}

function cloudinaryConfig(source = process.env) {
  const rawCloudName = cleanValue(source.CLOUDINARY_CLOUD_NAME);
  const rawApiKey = cleanValue(source.CLOUDINARY_API_KEY);
  const rawApiSecret = cleanValue(source.CLOUDINARY_API_SECRET);
  const rawFolder = cleanValue(source.CLOUDINARY_FOLDER);
  const folder = (rawFolder || 'beauty-salon').replace(/^\/+|\/+$/g, '');

  const cloudName = rawCloudName && !isPlaceholder(rawCloudName)
    && CLOUD_NAME_PATTERN.test(rawCloudName) ? rawCloudName : '';
  const apiKey = rawApiKey && !isPlaceholder(rawApiKey) ? rawApiKey : '';
  const apiSecret = rawApiSecret && !isPlaceholder(rawApiSecret) ? rawApiSecret : '';
  const folderValid = validFolder(folder);
  const configured = Boolean(cloudName && apiKey && apiSecret && folderValid);
  const anyValue = [rawCloudName, rawApiKey, rawApiSecret, rawFolder]
    .some((value) => value && !isPlaceholder(value));
  return {
    cloudName,
    apiKey,
    apiSecret,
    folder,
    folderValid,
    configured,
    partiallyConfigured: anyValue && !configured,
  };
}

function signParams(params, apiSecret) {
  const toSign = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  return crypto.createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

function validatePublicId(publicId, config) {
  const clean = cleanValue(publicId).replace(/^\/+|\/+$/g, '');
  const segments = clean.split('/');
  if (!clean || segments.some((segment) => !SEGMENT_PATTERN.test(segment)
      || segment === '.' || segment === '..')) {
    throw badRequest('Invalid uploaded picture path.');
  }
  if (clean !== config.folder && !clean.startsWith(`${config.folder}/`)) {
    throw badRequest('Picture does not belong to the configured Cloudinary folder.');
  }
  return clean;
}

/**
 * Accept a generated filename, public_id, or Cloudinary delivery URL.
 * The frontend may append #focus=x,y,zoom to the stored secure_url.
 */
function parsePublicId(input, config) {
  let value = cleanValue(input).split('#')[0];
  if (!value) throw badRequest('Uploaded picture filename or URL is required.');
  try {
    value = decodeURIComponent(value);
  } catch {
    throw badRequest('Invalid uploaded picture path.');
  }

  if (/^https?:\/\//i.test(value)) {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw badRequest('Invalid uploaded picture URL.');
    }
    if (parsed.hostname !== 'res.cloudinary.com') {
      throw badRequest('Picture URL does not belong to Cloudinary.');
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] !== config.cloudName || parts[1] !== 'image' || parts[2] !== 'upload') {
      throw badRequest('Picture URL does not belong to the configured Cloudinary account.');
    }
    let rest = parts.slice(3);
    // Delivery URLs may contain one transformation segment and/or a version.
    // Our saved URLs contain only the version, but tolerate both safely by
    // locating the configured folder in the remaining path.
    const folderParts = config.folder.split('/');
    const folderIndex = rest.findIndex((_, index) => folderParts
      .every((segment, offset) => rest[index + offset] === segment));
    if (folderIndex < 0) {
      throw badRequest('Picture URL does not belong to the configured Cloudinary folder.');
    }
    rest = rest.slice(folderIndex);
    let publicId = rest.join('/');
    const dot = publicId.lastIndexOf('.');
    if (dot > publicId.lastIndexOf('/')) {
      const ext = publicId.slice(dot).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) throw badRequest('Invalid uploaded picture URL.');
      publicId = publicId.slice(0, dot);
    }
    return validatePublicId(publicId, config);
  }

  value = value.replace(/^\/+/, '');
  if (value.startsWith('uploads/')) value = value.slice('uploads/'.length);
  const dot = value.lastIndexOf('.');
  if (dot > value.lastIndexOf('/')) {
    const ext = value.slice(dot).toLowerCase();
    if (IMAGE_EXTENSIONS.has(ext)) value = value.slice(0, dot);
  }
  if (!value.includes('/')) value = `${config.folder}/${value}`;
  return validatePublicId(value, config);
}

async function readJson(response) {
  const text = await response.text().catch(() => '');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: { message: text.slice(0, 300) } };
  }
}

function cloudinaryError(action, response, body) {
  const detail = body?.error?.message || body?.message || response.statusText || 'request failed';
  return new ApiError(502, `STORAGE_${action}_FAILED`,
    `Cloudinary ${action.toLowerCase()} failed (${response.status}): ${String(detail).slice(0, 300)}`);
}

function createCloudinaryStorage(config, fetchImpl = globalThis.fetch) {
  if (!config.configured) {
    throw new ApiError(503, 'STORAGE_NOT_CONFIGURED',
      'Cloudinary is not fully configured. Set CLOUDINARY_CLOUD_NAME, '
      + 'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the backend.');
  }
  if (typeof fetchImpl !== 'function' || typeof FormData !== 'function'
      || typeof Blob !== 'function') {
    throw new ApiError(503, 'STORAGE_UNAVAILABLE',
      'This Node.js version cannot contact Cloudinary. Use Node.js 18 or newer.');
  }

  const apiBase = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image`;

  async function signedPost(pathname, params, extraFields = {}) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signedParams = { ...params, timestamp };
    const form = new FormData();
    for (const [key, value] of Object.entries(extraFields)) {
      if (Array.isArray(value)) form.append(key, value[0], value[1]);
      else form.append(key, value);
    }
    for (const [key, value] of Object.entries(signedParams)) form.append(key, String(value));
    form.append('api_key', config.apiKey);
    form.append('signature', signParams(signedParams, config.apiSecret));

    let response;
    try {
      response = await fetchImpl(`${apiBase}/${pathname}`, { method: 'POST', body: form });
    } catch (err) {
      throw new ApiError(502, 'STORAGE_UNAVAILABLE',
        `Could not contact Cloudinary: ${err.message}`);
    }
    const body = await readJson(response);
    return { response, body };
  }

  return {
    config,
    parsePublicId: (input) => parsePublicId(input, config),

    async upload({ filename, buffer, contentType }) {
      const publicIdName = filename.replace(/\.[^.]+$/, '');
      if (!SEGMENT_PATTERN.test(publicIdName)) {
        throw badRequest('Invalid uploaded picture filename.');
      }
      const params = {
        folder: config.folder,
        overwrite: 'false',
        public_id: publicIdName,
      };
      const file = new Blob([buffer], { type: contentType });
      const { response, body } = await signedPost('upload', params, {
        file: [file, filename],
      });
      if (!response.ok || !body.secure_url) {
        throw cloudinaryError('UPLOAD', response, body);
      }
      return {
        secureUrl: body.secure_url,
        publicId: body.public_id || `${config.folder}/${publicIdName}`,
        assetId: body.asset_id || null,
        format: body.format || null,
        bytes: body.bytes || buffer.length,
        width: body.width || null,
        height: body.height || null,
      };
    },

    async remove(input) {
      const publicId = parsePublicId(input, config);
      const { response, body } = await signedPost('destroy', {
        invalidate: 'true',
        public_id: publicId,
      });
      if (body.result === 'not found') throw notFound('Uploaded file not found.');
      if (!response.ok || body.result !== 'ok') {
        throw cloudinaryError('DELETE', response, body);
      }
      return publicId;
    },
  };
}

module.exports = {
  cloudinaryConfig,
  createCloudinaryStorage,
  parsePublicId,
  signParams,
};
