'use strict';

const { z } = require('zod');
const { isValidDate, isValidTime } = require('./time');

const dateString = z.string().refine(isValidDate, 'Must be a real date in YYYY-MM-DD format.');
const timeString = z.string().refine(isValidTime, 'Must be a time in HH:MM (24h) format.');

const phoneString = z.string().trim().min(7).max(30)
  .regex(/^\+?[0-9\s\-()]+$/, 'Phone number contains invalid characters.');

/** Image may be a full URL, an uploaded path (/uploads/...), or a frontend asset path. */
const imageUrlString = z.string().trim().max(2048).refine(
  (value) => value === ''
    || /^https?:\/\//i.test(value)
    || value.startsWith('/uploads/')
    || value.startsWith('assets/')
    || value.startsWith('/assets/'),
  'Image must be an http(s) URL, an /uploads/ path, or an assets/ path.',
);

const hexColor = z.string().trim().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
  'Must be a hex colour such as #6f4e37.');

const idParam = z.coerce.number().int().positive();

module.exports = { z, dateString, timeString, phoneString, imageUrlString, hexColor, idParam };
