'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizePhone, generateBookingCode, normalizeStatus,
} = require('../src/shared/utils');
const { HELD_STATUSES, FREE_STATUSES } = require('../src/modules/bookings/bookings.constants');
const { canWorkerDoService } = require('../src/modules/bookings/availability.service');
const {
  createBookingSchema, cancelBookingSchema,
} = require('../src/modules/bookings/bookings.validation');
const { settingsSchema, themeSchema } = require('../src/modules/salon-settings/salon-settings.validation');
const { createServiceSchema } = require('../src/modules/services/services.validation');

test('held statuses block a slot, free statuses release it', () => {
  assert.deepEqual(HELD_STATUSES, ['pending', 'confirmed', 'finished']);
  assert.deepEqual(FREE_STATUSES, ['cancelled', 'no-show', 'released']);
});

test('phone normalisation matches formatted and plain numbers', () => {
  assert.equal(normalizePhone('+251 911 234 567'), '+251911234567');
  assert.equal(normalizePhone('0911-234-567'), '0911234567');
});

test('booking codes are readable and prefixed', () => {
  assert.match(generateBookingCode(), /^LUL-[A-Z2-9]{6}$/);
  assert.match(generateBookingCode('WALK'), /^WALK-[A-Z2-9]{6}$/);
});

test('status input is normalised to the stored form', () => {
  assert.equal(normalizeStatus('no_show'), 'no-show');
  assert.equal(normalizeStatus('No Show'), 'no-show');
  assert.equal(normalizeStatus(' CONFIRMED '), 'confirmed');
});

test('worker capability: links, specialties, and unrestricted workers', () => {
  const braids = { id: '1', category: 'Hair' };
  const manicure = { id: '6', category: 'Nails' };
  const stylist = { specialties: ['Hair'], serviceIds: ['1'] };
  const nailTech = { specialties: ['Nails'], serviceIds: [] };
  const allRounder = { specialties: [], serviceIds: [] };

  assert.equal(canWorkerDoService(stylist, braids), true);
  assert.equal(canWorkerDoService(stylist, manicure), false);
  assert.equal(canWorkerDoService(nailTech, manicure), true);
  assert.equal(canWorkerDoService(allRounder, manicure), true);
  // A brand-new Hair service (not linked yet) is still bookable by specialty.
  assert.equal(canWorkerDoService(stylist, { id: '99', category: 'Hair' }), true);
});

test('booking schema accepts the frontend payload and "any" worker', () => {
  const parsed = createBookingSchema.parse({
    serviceId: '1', workerId: 'any', date: '2026-12-24', time: '10:00',
    customerName: 'Bethel A.', phone: '+251 911 234 567',
  });
  assert.equal(parsed.serviceId, 1);
  assert.equal(parsed.workerId, 'any');
});

test('booking schema rejects bad date, time and missing phone', () => {
  const base = {
    serviceId: 1, workerId: 2, date: '2026-12-24', time: '10:00',
    customerName: 'Bethel A.', phone: '0911234567',
  };
  assert.equal(createBookingSchema.safeParse({ ...base, date: '2026-02-30' }).success, false);
  assert.equal(createBookingSchema.safeParse({ ...base, time: '25:00' }).success, false);
  const { phone, ...withoutPhone } = base;
  assert.equal(createBookingSchema.safeParse(withoutPhone).success, false);
});

test('cancel schema requires code and phone', () => {
  assert.equal(cancelBookingSchema.safeParse({ code: 'LUL-ABC123', phone: '0911234567' }).success, true);
  assert.equal(cancelBookingSchema.safeParse({ code: 'LUL-ABC123' }).success, false);
});

test('settings and theme schemas validate hours and colours', () => {
  assert.equal(settingsSchema.safeParse({
    name: 'Ladies Corner Beauty Salon', openTime: '09:00', closeTime: '20:00',
    slotMinutes: 30, openDays: [0, 1, 2, 3, 4, 5, 6],
  }).success, true);
  // Booking starts are at most every 30 minutes now.
  assert.equal(settingsSchema.safeParse({ slotMinutes: 60 }).success, false);
  assert.equal(settingsSchema.safeParse({ slotMinutes: 15 }).success, true);
  assert.equal(settingsSchema.safeParse({
    openTime: '20:00', closeTime: '09:00',
  }).success, false);
  assert.equal(themeSchema.safeParse({ primary: '#6f4e37' }).success, true);
  assert.equal(themeSchema.safeParse({ primary: 'brown' }).success, false);
});

test('service schema accepts uploaded paths and image URLs, rejects scripts', () => {
  const base = {
    name: 'Gel Manicure', category: 'Nails', price: 800, durationMin: 60,
  };
  assert.equal(createServiceSchema.safeParse({ ...base, imageUrl: '/uploads/123-nails.jpg' }).success, true);
  assert.equal(createServiceSchema.safeParse({ ...base, imageUrl: 'https://example.com/nails.jpg' }).success, true);
  assert.equal(createServiceSchema.safeParse({ ...base, imageUrl: 'javascript:alert(1)' }).success, false);
});
