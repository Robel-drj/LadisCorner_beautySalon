'use strict';

const { z, phoneString } = require('../../shared/validation');

const createRatingSchema = z.object({
  code: z.string().trim().min(3).max(40),
  phone: phoneString,
  stars: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).default(''),
  displayName: z.string().trim().max(80).default(''),
});

const hideRatingSchema = z.object({ hidden: z.boolean() });

module.exports = { createRatingSchema, hideRatingSchema };
