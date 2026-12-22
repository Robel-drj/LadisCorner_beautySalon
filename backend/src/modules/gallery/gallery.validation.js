'use strict';

const { z, imageUrlString } = require('../../shared/validation');

const galleryFields = {
  id: z.union([z.string(), z.number()]).optional(), // client temp id, ignored
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(60).default('Hair'),
  imageUrl: imageUrlString.refine((v) => v !== '', 'imageUrl is required.'),
  caption: z.string().trim().max(1000).default(''),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
};

const createGallerySchema = z.object(galleryFields);
const updateGallerySchema = z.object(galleryFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');
const listGalleryQuerySchema = z.object({ category: z.string().trim().max(60).optional() });

module.exports = { createGallerySchema, updateGallerySchema, listGalleryQuerySchema };
