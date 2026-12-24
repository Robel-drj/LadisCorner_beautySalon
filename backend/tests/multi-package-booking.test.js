'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createBookingSchema, availabilityQuerySchema, updateBookingSchema,
} = require('../src/modules/bookings/bookings.validation');
const {
  canWorkerDoService, selectedServiceIds, serviceTotals, isPackageService,
} = require('../src/modules/bookings/availability.service');

const base = {
  workerId: 'any', branchId: 1, date: '2026-12-25', time: '08:00',
  customerName: 'Test Customer', phone: '0911234567',
};

test('create booking accepts serviceIds and derives primary serviceId', () => {
  const parsed = createBookingSchema.parse({ ...base, serviceIds: [15, 18] });
  assert.deepEqual(parsed.serviceIds, [15, 18]);
  assert.equal(parsed.serviceId, 15);
});

test('create booking remains backward compatible with single serviceId', () => {
  const parsed = createBookingSchema.parse({ ...base, serviceId: 15 });
  assert.deepEqual(parsed.serviceIds, [15]);
});

test('duplicate and empty package selections are rejected', () => {
  assert.equal(createBookingSchema.safeParse(
    { ...base, serviceIds: [15, 15] }).success, false);
  assert.equal(createBookingSchema.safeParse(
    { ...base, serviceIds: [] }).success, false);
  assert.equal(createBookingSchema.safeParse(base).success, false);
});

test('availability accepts comma list and repeated serviceIds', () => {
  const comma = availabilityQuerySchema.parse({
    date: '2026-12-25', workerId: 'any', branchId: 1, serviceIds: '15,18',
  });
  assert.deepEqual(comma.serviceIds, [15, 18]);
  const repeated = availabilityQuerySchema.parse({
    date: '2026-12-25', workerId: 'any', branchId: 1, serviceIds: ['15', '18'],
  });
  assert.deepEqual(repeated.serviceIds, [15, 18]);
});

test('owner update accepts explicit multi-package replacement', () => {
  const parsed = updateBookingSchema.parse({ serviceIds: [16, 18] });
  assert.deepEqual(parsed.serviceIds, [16, 18]);
  assert.equal(parsed.serviceId, 16);
});

test('server totals sum package price and duration', () => {
  const totals = serviceTotals([
    { name: "Bride's full package", price: 8500, durationMin: 240 },
    { name: 'Weekend glow package', price: 2400, durationMin: 120 },
  ]);
  assert.equal(totals.totalPrice, 10900);
  assert.equal(totals.durationMin, 360);
  assert.equal(totals.serviceNames, "Bride's full package + Weekend glow package");
});

test('worker capability must cover every selected package', () => {
  const packages = [
    { id: 15, category: 'Bridal & Packages' },
    { id: 18, category: 'Bridal & Packages' },
  ];
  const both = { specialties: ['Hair'], serviceIds: [15, 18] };
  const oneOnly = { specialties: ['Hair'], serviceIds: [15] };
  assert.equal(packages.every((s) => canWorkerDoService(both, s)), true);
  assert.equal(packages.every((s) => canWorkerDoService(oneOnly, s)), false);
});

test('package category recognition and selected ids normalization', () => {
  assert.equal(isPackageService({ category: 'Bridal & Packages' }), true);
  assert.equal(isPackageService({ category: 'Hair' }), false);
  assert.deepEqual(selectedServiceIds({ serviceIds: ['15', 18] }), [15, 18]);
  assert.deepEqual(selectedServiceIds({ serviceId: 15 }), [15]);
});
