'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { authLimiter } = require('../../middleware/rateLimit');
const { loginSchema } = require('./auth.validation');
const controller = require('./auth.controller');

const router = express.Router();

router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.get('/me', requireOwner, controller.me);

module.exports = router;
