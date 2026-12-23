'use strict';

const { z } = require('../../shared/validation');

/** Map link may be empty or a full http(s) URL (e.g. a Google Maps link). */
const mapUrlString = z.string().trim().max(2048).refine(
  (value) => value === '' || /^https?:\/\//i.test(value),
  'Map URL must be an http(s) URL.',
);

const branchFields = {
  id: z.union([z.string(), z.number()]).optional(), // client temp id, ignored
  name: z.string().trim().min(1).max(160),
  location: z.string().trim().max(500).default(''),
  phone: z.string().trim().max(30).default(''),
  hours: z.string().trim().max(200).default(''),
  mapUrl: mapUrlString.default(''),
  mapQuery: z.string().trim().max(500).default(''),
  // No default here: the service defaults new branches to active, and an
  // update that omits isActive must leave the stored value alone.
  isActive: z.boolean().optional(),
  active: z.boolean().optional(), // alias accepted from older clients
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
};

const createBranchSchema = z.object(branchFields);
const updateBranchSchema = z.object(branchFields).partial()
  .refine((data) => Object.keys(data).filter((k) => k !== 'id').length > 0, 'Nothing to update.');

module.exports = { createBranchSchema, updateBranchSchema };
