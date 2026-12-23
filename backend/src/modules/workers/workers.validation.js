'use strict';

const { z, imageUrlString } = require('../../shared/validation');

const workerFields = {
  id: z.union([z.string(), z.number()]).optional(), // client temp id, ignored
  name: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(160),
  specialties: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  bio: z.string().trim().max(3000).default(''),
  rating: z.coerce.number().min(0).max(5).default(5),
  imageUrl: imageUrlString.default(''),
  active: z.boolean().default(true),
  // Optional: omitted/null on create defaults to Branch 1 (first branch).
  branchId: z.coerce.number().int().positive().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
  serviceIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
};

const createWorkerSchema = z.object(workerFields);
const updateWorkerSchema = z.object(workerFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');

module.exports = { createWorkerSchema, updateWorkerSchema };
