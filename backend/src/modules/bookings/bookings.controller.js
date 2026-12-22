'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./bookings.service');
const availability = require('./availability.service');

module.exports = {
  createPublic: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createBooking(req.body));
  }),
  cancelPublic: asyncHandler(async (req, res) => {
    res.json(await service.cancelBookingByCode(req.body.code, req.body.phone));
  }),
  lookupPublic: asyncHandler(async (req, res) => {
    res.json(await service.lookupBooking(req.body.code, req.body.phone));
  }),
  getAvailability: asyncHandler(async (req, res) => {
    res.json(await availability.getAvailability(req.query));
  }),

  listOwner: asyncHandler(async (req, res) => res.json(await service.listBookings(req.query))),
  getOwner: asyncHandler(async (req, res) => res.json(await service.getBooking(req.params.id))),
  createOwner: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createBooking(req.body, { owner: true }));
  }),
  createWalkIn: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createBooking(req.body, { owner: true, walkIn: true }));
  }),
  updateOwner: asyncHandler(async (req, res) => {
    res.json(await service.updateBooking(req.params.id, req.body));
  }),
  moveOwner: asyncHandler(async (req, res) => {
    res.json(await service.moveBooking(req.params.id, req.body));
  }),
  deleteOwner: asyncHandler(async (req, res) => {
    res.json(await service.deleteBooking(req.params.id));
  }),
  statusAction: (action) => asyncHandler(async (req, res) => {
    res.json(await service.changeStatus(req.params.id, action));
  }),

  listBlockedSlots: asyncHandler(async (req, res) => {
    res.json(await service.listBlockedSlots(req.query));
  }),
  createBlockedSlot: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createBlockedSlot(req.body));
  }),
  deleteBlockedSlot: asyncHandler(async (req, res) => {
    res.json(await service.deleteBlockedSlot(req.params.id));
  }),
};
