'use strict';

const asyncHandler = require('../../middleware/asyncHandler');
const service = require('./finance.service');

module.exports = {
  overview: asyncHandler(async (req, res) => res.json(await service.overview(req.query))),
  createEntry: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createEntry(req.body));
  }),
  updateEntry: asyncHandler(async (req, res) => {
    res.json(await service.updateEntry(req.params.id, req.body));
  }),
  deleteEntry: asyncHandler(async (req, res) => {
    res.json(await service.deleteEntry(req.params.id));
  }),
  recordPayment: asyncHandler(async (req, res) => {
    res.status(201).json(await service.recordPayment(req.params.id, req.body));
  }),
  recordBookingPayment: asyncHandler(async (req, res) => {
    res.status(201).json(await service.recordBookingPayment(req.params.bookingId, req.body));
  }),
  updatePayment: asyncHandler(async (req, res) => {
    res.json(await service.updatePayment(req.params.id, req.body));
  }),
  deletePayment: asyncHandler(async (req, res) => {
    res.json(await service.deletePayment(req.params.id));
  }),
  createRecurring: asyncHandler(async (req, res) => {
    res.status(201).json(await service.createRecurring(req.body));
  }),
  updateRecurring: asyncHandler(async (req, res) => {
    res.json(await service.updateRecurring(req.params.id, req.body));
  }),
  deleteRecurring: asyncHandler(async (req, res) => {
    res.json(await service.deleteRecurring(req.params.id));
  }),
  markRecurringPaid: asyncHandler(async (req, res) => {
    res.status(201).json(await service.markRecurringPaid(req.params.id, req.body));
  }),
  saveBudget: asyncHandler(async (req, res) => {
    res.status(201).json(await service.saveBudget(req.body));
  }),
  deleteBudget: asyncHandler(async (req, res) => {
    res.json(await service.deleteBudget(req.params.id));
  }),
  exportCsv: asyncHandler(async (req, res) => {
    const csv = await service.exportCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hilina-finance.csv"');
    res.send(`\ufeff${csv}`);
  }),
};
