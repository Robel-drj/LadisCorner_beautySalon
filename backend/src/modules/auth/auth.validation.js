'use strict';

const { z } = require('../../shared/validation');

const loginSchema = z.object({
  username: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(160).optional(),
  password: z.string().min(1).max(200),
}).refine((data) => data.username || data.email, {
  message: 'Username or email is required.',
});

module.exports = { loginSchema };
