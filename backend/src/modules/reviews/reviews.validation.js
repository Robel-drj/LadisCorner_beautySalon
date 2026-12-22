'use strict';

const { z } = require('../../shared/validation');

const reviewFields = {
  id: z.union([z.string(), z.number()]).optional(),
  name: z.string().trim().min(1).max(120),
  service: z.string().trim().max(160).default(''),
  rating: z.coerce.number().min(1).max(5),
  text: z.string().trim().min(1).max(3000),
  published: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
};

const createReviewSchema = z.object(reviewFields);
const updateReviewSchema = z.object(reviewFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');

module.exports = { createReviewSchema, updateReviewSchema };
