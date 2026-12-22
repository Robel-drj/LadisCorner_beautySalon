'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { settingsSchema, themeSchema } = require('./salon-settings.validation');
const controller = require('./salon-settings.controller');

/** Public: GET /settings, GET /theme */
const publicRouter = express.Router();
publicRouter.get('/settings', controller.getSettings);
publicRouter.get('/theme', controller.getTheme);

/** Owner: GET|PUT|PATCH /owner/settings, GET|PUT|PATCH /owner/theme */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/settings', controller.getSettings);
ownerRouter.put('/settings', validate({ body: settingsSchema }), controller.updateSettings);
ownerRouter.patch('/settings', validate({ body: settingsSchema }), controller.updateSettings);
ownerRouter.get('/theme', controller.getTheme);
ownerRouter.put('/theme', validate({ body: themeSchema }), controller.updateTheme);
ownerRouter.patch('/theme', validate({ body: themeSchema }), controller.updateTheme);

module.exports = { publicRouter, ownerRouter };
