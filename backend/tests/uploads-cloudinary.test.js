'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  cloudinaryConfig,
  createCloudinaryStorage,
  parsePublicId,
} = require('../src/modules/uploads/uploads.storage');
const { createServiceSchema } = require('../src/modules/services/services.validation');

const config = cloudinaryConfig({
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: '123456789',
  CLOUDINARY_API_SECRET: 'test-secret',
  CLOUDINARY_FOLDER: 'beauty-salon',
});

test('cloudinary config requires all credentials and defaults folder', () => {
  assert.equal(config.configured, true);
  assert.equal(cloudinaryConfig({}).configured, false);
  assert.equal(cloudinaryConfig({}).partiallyConfigured, false);
  assert.equal(cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'demo-cloud' }).partiallyConfigured, true);
  assert.equal(cloudinaryConfig({
    CLOUDINARY_CLOUD_NAME: 'YOUR_CLOUD_NAME',
    CLOUDINARY_API_KEY: 'CHANGE_ME',
    CLOUDINARY_API_SECRET: 'CHANGE_ME',
  }).configured, false);
  assert.equal(cloudinaryConfig({
    CLOUDINARY_CLOUD_NAME: 'demo-cloud',
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
  }).folder, 'beauty-salon');
});

test('signed Cloudinary upload sends file and returns secure_url', async () => {
  let seenUrl;
  let seenForm;
  const storage = createCloudinaryStorage(config, async (url, options) => {
    seenUrl = url;
    seenForm = options.body;
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/v123/beauty-salon/123-abc.jpg',
        public_id: 'beauty-salon/123-abc',
        asset_id: 'asset-1',
        format: 'jpg',
        bytes: 4,
        width: 100,
        height: 80,
      }),
    };
  });

  const saved = await storage.upload({
    filename: '123-abc.jpg',
    buffer: Buffer.from('jpeg'),
    contentType: 'image/jpeg',
  });

  assert.equal(seenUrl, 'https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
  assert.equal(saved.secureUrl,
    'https://res.cloudinary.com/demo-cloud/image/upload/v123/beauty-salon/123-abc.jpg');
  assert.equal(saved.publicId, 'beauty-salon/123-abc');
  assert.equal(seenForm.get('api_key'), '123456789');
  assert.equal(seenForm.get('folder'), 'beauty-salon');
  assert.equal(seenForm.get('overwrite'), 'false');
  assert.equal(seenForm.get('public_id'), '123-abc');
  assert.equal(seenForm.get('file').name, '123-abc.jpg');
  assert.equal(seenForm.get('file').type, 'image/jpeg');

  const timestamp = seenForm.get('timestamp');
  const expected = crypto.createHash('sha1')
    .update(`folder=beauty-salon&overwrite=false&public_id=123-abc&timestamp=${timestamp}test-secret`)
    .digest('hex');
  assert.equal(seenForm.get('signature'), expected);
});

test('Cloudinary upload failure is a clear storage error', async () => {
  const storage = createCloudinaryStorage(config, async () => ({
    ok: false,
    status: 401,
    statusText: 'Unauthorized',
    text: async () => JSON.stringify({ error: { message: 'Invalid signature' } }),
  }));
  await assert.rejects(
    storage.upload({ filename: 'x.jpg', buffer: Buffer.from('x'), contentType: 'image/jpeg' }),
    (err) => err.status === 502
      && err.code === 'STORAGE_UPLOAD_FAILED'
      && /Invalid signature/.test(err.message),
  );
});

test('parsePublicId accepts secure_url with focus and rejects other folders', () => {
  assert.equal(parsePublicId(
    'https://res.cloudinary.com/demo-cloud/image/upload/v123/beauty-salon/123-abc.jpg#focus=0.500,0.180,1.20',
    config,
  ), 'beauty-salon/123-abc');
  assert.equal(parsePublicId('123-abc.jpg', config), 'beauty-salon/123-abc');
  assert.equal(parsePublicId('beauty-salon/123-abc', config), 'beauty-salon/123-abc');
  assert.throws(() => parsePublicId('other-folder/123-abc', config), /configured Cloudinary folder/);
  assert.throws(() => parsePublicId(
    'https://res.cloudinary.com/other-cloud/image/upload/v123/beauty-salon/123-abc.jpg', config,
  ), /configured Cloudinary account/);
});

test('signed Cloudinary delete destroys only parsed public_id', async () => {
  let seenForm;
  const storage = createCloudinaryStorage(config, async (url, options) => {
    assert.equal(url, 'https://api.cloudinary.com/v1_1/demo-cloud/image/destroy');
    seenForm = options.body;
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ result: 'ok' }),
    };
  });
  const publicId = await storage.remove(
    'https://res.cloudinary.com/demo-cloud/image/upload/v123/beauty-salon/123-abc.jpg#focus=0.5,0.2,1',
  );
  assert.equal(publicId, 'beauty-salon/123-abc');
  assert.equal(seenForm.get('public_id'), 'beauty-salon/123-abc');
  assert.equal(seenForm.get('invalidate'), 'true');
});

test('image validation accepts Cloudinary secure_url with focus fragment', () => {
  const parsed = createServiceSchema.safeParse({
    name: 'Gel Manicure',
    category: 'Nails',
    price: 800,
    durationMin: 60,
    imageUrl: 'https://res.cloudinary.com/demo-cloud/image/upload/v123/beauty-salon/123-abc.jpg#focus=0.500,0.180,1.20',
  });
  assert.equal(parsed.success, true);
});
