'use strict';

const { z } = require('../../shared/validation');

const faqFields = {
  id: z.union([z.string(), z.number()]).optional(),
  question: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(4000),
  published: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
};

const createFaqSchema = z.object(faqFields);
const updateFaqSchema = z.object(faqFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');

module.exports = { createFaqSchema, updateFaqSchema };
