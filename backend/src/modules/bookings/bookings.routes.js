'use strict';

const express = require('express');
const validate = require('../../middleware/validate');
const { requireOwner } = require('../../middleware/auth');
const { bookingLimiter } = require('../../middleware/rateLimit');
const { z, idParam } = require('../../shared/validation');
const {
  createBookingSchema, cancelBookingSchema, availabilityQuerySchema,
  listBookingsQuerySchema, updateBookingSchema, moveBookingSchema,
  createBlockedSlotSchema, listBlockedSlotsQuerySchema,
} = require('./bookings.validation');
const controller = require('./bookings.controller');

const paramsSchema = z.object({ id: idParam });

/** Public booking + availability, mounted under /api. */
const publicRouter = express.Router();
publicRouter.get('/availability', validate({ query: availabilityQuerySchema }), controller.getAvailability);
publicRouter.post('/bookings', bookingLimiter, validate({ body: createBookingSchema }), controller.createPublic);
publicRouter.post('/bookings/cancel', bookingLimiter, validate({ body: cancelBookingSchema }), controller.cancelPublic);
publicRouter.post('/bookings/lookup', bookingLimiter, validate({ body: cancelBookingSchema }), controller.lookupPublic);

/** Owner booking management, mounted under /api/owner. */
const ownerRouter = express.Router();
ownerRouter.use(requireOwner);
ownerRouter.get('/bookings', validate({ query: listBookingsQuerySchema }), controller.listOwner);
ownerRouter.post('/bookings/walk-in', validate({ body: createBookingSchema }), controller.createWalkIn);
ownerRouter.post('/bookings', validate({ body: createBookingSchema }), controller.createOwner);
ownerRouter.get('/bookings/:id', validate({ params: paramsSchema }), controller.getOwner);
ownerRouter.put('/bookings/:id', validate({ params: paramsSchema, body: updateBookingSchema }), controller.updateOwner);
ownerRouter.patch('/bookings/:id', validate({ params: paramsSchema, body: updateBookingSchema }), controller.updateOwner);
ownerRouter.delete('/bookings/:id', validate({ params: paramsSchema }), controller.deleteOwner);
ownerRouter.patch('/bookings/:id/move', validate({ params: paramsSchema, body: moveBookingSchema }), controller.moveOwner);
ownerRouter.post('/bookings/:id/move', validate({ params: paramsSchema, body: moveBookingSchema }), controller.moveOwner);
for (const action of ['confirm', 'cancel', 'finish', 'no-show', 'release']) {
  ownerRouter.post(`/bookings/:id/${action}`, validate({ params: paramsSchema }), controller.statusAction(action));
  ownerRouter.patch(`/bookings/:id/${action}`, validate({ params: paramsSchema }), controller.statusAction(action));
}
ownerRouter.get('/blocked-slots', validate({ query: listBlockedSlotsQuerySchema }), controller.listBlockedSlots);
ownerRouter.post('/blocked-slots', validate({ body: createBlockedSlotSchema }), controller.createBlockedSlot);
ownerRouter.delete('/blocked-slots/:id', validate({ params: paramsSchema }), controller.deleteBlockedSlot);

module.exports = { publicRouter, ownerRouter };
