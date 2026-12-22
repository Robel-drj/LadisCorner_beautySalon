'use strict';

const { z, imageUrlString } = require('../../shared/validation');

const serviceFields = {
  // Client-side temporary ids (e.g. "s1712345678") are accepted and ignored;
  // the database id in the response is the real one.
  id: z.union([z.string(), z.number()]).optional(),
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().max(180).regex(/^[a-z0-9-]*$/, 'Slug may contain lowercase letters, numbers and dashes.').optional(),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().max(3000).default(''),
  price: z.coerce.number().min(0).max(10000000),
  currency: z.string().trim().min(1).max(10).default('ETB'),
  durationMin: z.coerce.number().int().min(5).max(720),
  imageUrl: imageUrlString.default(''),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
};

const createServiceSchema = z.object(serviceFields);
const updateServiceSchema = z.object(serviceFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');

const listServicesQuerySchema = z.object({
  category: z.string().trim().max(60).optional(),
});

module.exports = { createServiceSchema, updateServiceSchema, listServicesQuerySchema };
