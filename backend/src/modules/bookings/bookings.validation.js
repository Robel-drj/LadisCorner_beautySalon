'use strict';

const { z, dateString, timeString, phoneString } = require('../../shared/validation');
const { normalizeStatus } = require('../../shared/utils');
const { ALL_STATUSES } = require('./bookings.constants');

const workerIdInput = z.union([
  z.literal('any'),
  z.coerce.number().int().positive(),
  z.string().regex(/^\d+$/, 'workerId must be a worker id or "any".').transform(Number),
]);

/** Optional branch: omitted/null means "derive it from the worker". */
const branchIdInput = z.coerce.number().int().positive().nullable().optional();

const serviceIdInput = z.coerce.number().int().positive();

/** serviceIds accepts [15,18], ["15","18"], "15,18", or repeated query
 * params (which Express/zod sees as an array). Duplicates are rejected
 * here so one service can never be charged twice. */
const serviceIdsInput = z.preprocess((value) => {
  if (typeof value === 'string') {
    return value.split(',').map((part) => part.trim()).filter(Boolean);
  }
  return value;
}, z.array(serviceIdInput).min(1, 'Choose at least one service or package.')
  .max(20, 'Too many services selected.')
  .refine((ids) => new Set(ids).size === ids.length,
    'The same service cannot be selected twice.'));

function normalizeServiceSelection(data) {
  const serviceIds = data.serviceIds?.length
    ? data.serviceIds
    : (data.serviceId ? [data.serviceId] : undefined);
  return { ...data, serviceIds, serviceId: serviceIds?.[0] };
}

const statusInput = z.string().transform(normalizeStatus)
  .refine((value) => ALL_STATUSES.includes(value),
    `Status must be one of: ${ALL_STATUSES.join(', ')}.`);

const createBookingSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(), // client temp id, ignored
  code: z.string().max(40).optional(), // server always generates the real code
  serviceId: serviceIdInput.optional(),
  serviceIds: serviceIdsInput.optional(),
  workerId: workerIdInput.default('any'),
  branchId: branchIdInput,
  date: dateString,
  time: timeString,
  customerName: z.string().trim().min(1).max(160).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  phone: phoneString.optional(),
  customerPhone: phoneString.optional(),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  notes: z.string().trim().max(2000).optional().default(''),
  status: statusInput.optional(),
  walkIn: z.boolean().optional(),
  force: z.boolean().optional(), // owner only: book despite a blocked slot / specialty
}).refine((data) => !data.serviceId || !data.serviceIds
  || data.serviceIds.includes(data.serviceId), {
  message: 'serviceId must be one of the selected services.', path: ['serviceId'],
}).transform((data) => normalizeServiceSelection({
  ...data,
  customerName: data.customerName || data.name,
  phone: data.phone || data.customerPhone,
})).refine((data) => Boolean(data.serviceIds?.length), {
  message: 'Please choose at least one service or package.', path: ['serviceIds'],
}).refine((data) => Boolean(data.customerName), {
  message: 'customerName is required.', path: ['customerName'],
}).refine((data) => Boolean(data.phone), {
  message: 'phone is required.', path: ['phone'],
});

const cancelBookingSchema = z.object({
  code: z.string().trim().min(3).max(40),
  phone: phoneString,
});

const availabilityQuerySchema = z.object({
  date: dateString,
  workerId: workerIdInput.optional(),
  branchId: z.coerce.number().int().positive().optional(),
  serviceId: serviceIdInput.optional(),
  serviceIds: serviceIdsInput.optional(),
}).transform(normalizeServiceSelection);

const listBookingsQuerySchema = z.object({
  date: dateString.optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  status: statusInput.optional(),
  workerId: workerIdInput.optional(),
  branchId: z.coerce.number().int().positive().optional(),
  serviceId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(160).optional(),
});

const updateBookingSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  code: z.string().max(40).optional(),
  serviceId: serviceIdInput.optional(),
  serviceIds: serviceIdsInput.optional(),
  workerId: workerIdInput.optional(),
  branchId: branchIdInput,
  date: dateString.optional(),
  time: timeString.optional(),
  customerName: z.string().trim().min(1).max(160).optional(),
  phone: phoneString.optional(),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  notes: z.string().trim().max(2000).optional(),
  status: statusInput.optional(),
  walkIn: z.boolean().optional(),
  force: z.boolean().optional(),
}).refine((data) => !data.serviceId || !data.serviceIds
  || data.serviceIds.includes(data.serviceId), {
  message: 'serviceId must be one of the selected services.', path: ['serviceId'],
}).transform(normalizeServiceSelection)
  .refine((data) => Object.keys(data).filter((k) => !['id', 'code'].includes(k)).length > 0,
    'Nothing to update.');

const moveBookingSchema = z.object({
  date: dateString,
  time: timeString,
  workerId: workerIdInput.optional(),
  branchId: branchIdInput,
  force: z.boolean().optional(),
});

const createBlockedSlotSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(), // client temp id, ignored
  date: dateString,
  time: timeString,
  endTime: timeString.optional(),
  durationMin: z.coerce.number().int().min(5).max(720).optional(),
  workerId: workerIdInput.default('any'),
  reason: z.string().trim().max(500).optional().default(''),
});

const listBlockedSlotsQuerySchema = z.object({
  date: dateString.optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  workerId: workerIdInput.optional(),
});

module.exports = {
  createBookingSchema, cancelBookingSchema, availabilityQuerySchema,
  listBookingsQuerySchema, updateBookingSchema, moveBookingSchema,
  createBlockedSlotSchema, listBlockedSlotsQuerySchema, statusInput,
  serviceIdsInput, normalizeServiceSelection,
};
