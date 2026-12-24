'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { z, idParam } = require('../../shared/validation');
const {
  createEntrySchema, updateEntrySchema, paymentSchema, updatePaymentSchema,
  recurringSchema, updateRecurringSchema, markRecurringPaidSchema,
  budgetSchema, filtersSchema,
} = require('./finance.validation');
const controller = require('./finance.controller');

const paramsSchema = z.object({ id: idParam });
const bookingParamsSchema = z.object({ bookingId: idParam });

/** Owner-only finance tracker, mounted under /api/owner/finance. */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/', validate({ query: filtersSchema }), controller.overview);
ownerRouter.get('/export.csv', validate({ query: filtersSchema }), controller.exportCsv);
ownerRouter.post('/entries', validate({ body: createEntrySchema }), controller.createEntry);
ownerRouter.patch('/entries/:id',
  validate({ params: paramsSchema, body: updateEntrySchema }), controller.updateEntry);
ownerRouter.put('/entries/:id',
  validate({ params: paramsSchema, body: updateEntrySchema }), controller.updateEntry);
ownerRouter.delete('/entries/:id',
  validate({ params: paramsSchema }), controller.deleteEntry);
ownerRouter.post('/entries/:id/payments',
  validate({ params: paramsSchema, body: paymentSchema }), controller.recordPayment);
ownerRouter.post('/bookings/:bookingId/payments',
  validate({ params: bookingParamsSchema, body: paymentSchema }),
  controller.recordBookingPayment);
ownerRouter.patch('/payments/:id',
  validate({ params: paramsSchema, body: updatePaymentSchema }), controller.updatePayment);
ownerRouter.delete('/payments/:id',
  validate({ params: paramsSchema }), controller.deletePayment);
ownerRouter.post('/recurring',
  validate({ body: recurringSchema }), controller.createRecurring);
ownerRouter.patch('/recurring/:id',
  validate({ params: paramsSchema, body: updateRecurringSchema }),
  controller.updateRecurring);
ownerRouter.delete('/recurring/:id',
  validate({ params: paramsSchema }), controller.deleteRecurring);
ownerRouter.post('/recurring/:id/mark-paid',
  validate({ params: paramsSchema, body: markRecurringPaidSchema }),
  controller.markRecurringPaid);
ownerRouter.post('/budgets', validate({ body: budgetSchema }), controller.saveBudget);
ownerRouter.delete('/budgets/:id',
  validate({ params: paramsSchema }), controller.deleteBudget);

module.exports = { ownerRouter };
