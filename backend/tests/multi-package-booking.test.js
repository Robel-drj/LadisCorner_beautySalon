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

test('cross-category serviceIds are accepted and totalled together', async () => {
  const parsed = createBookingSchema.parse({ ...base, serviceIds: [5, 7, 11, 18] });
  assert.deepEqual(parsed.serviceIds, [5, 7, 11, 18]);
  const servicesRepository = require('../src/modules/services/services.repository');
  const { resolveSelectedServices } = require('../src/modules/bookings/availability.service');
  const rows = {
    5: { id: 5, name: 'Hair colour', category: 'Hair', price: 2200, durationMin: 90, active: true },
    7: { id: 7, name: 'Party makeup', category: 'Makeup', price: 1800, durationMin: 60, active: true },
    11: { id: 11, name: 'Gel polish', category: 'Nails', price: 800, durationMin: 45, active: true },
    18: { id: 18, name: 'Weekend glow package', category: 'Bridal & Packages', price: 2400, durationMin: 120, active: true },
  };
  const original = servicesRepository.getServiceById;
  servicesRepository.getServiceById = async (id) => rows[id] || null;
  try {
    const services = await resolveSelectedServices([5, 7, 11, 18]);
    const totals = serviceTotals(services);
    assert.equal(totals.totalPrice, 7200);
    assert.equal(totals.durationMin, 315);
    assert.match(totals.serviceNames, /Hair colour \+ Party makeup \+ Gel polish/);
    await assert.rejects(() => resolveSelectedServices([5, 5]), /selected twice/);
    rows[7].active = false;
    await assert.rejects(() => resolveSelectedServices([7]), /not available/);
  } finally {
    servicesRepository.getServiceById = original;
  }
});

test('Albaso + Everyday makeup falls back to longest-service main worker', () => {
  const { eligibleWorkers, mainService } =
    require('../src/modules/bookings/availability.service');
  const selected = [
    { id: 1, name: 'Albaso / Shuruba styling', category: 'Hair', price: 1800, durationMin: 120 },
    { id: 7, name: 'Everyday makeup', category: 'Makeup', price: 1200, durationMin: 45 },
  ];
  const workers = [
    { id: 1, name: 'Meron', specialties: ['Hair', 'Bridal & Packages'], serviceIds: [] },
    { id: 2, name: 'Selam', specialties: ['Makeup', 'Bridal & Packages'], serviceIds: [] },
    { id: 3, name: 'Tigist', specialties: ['Hair'], serviceIds: [] },
    { id: 4, name: 'Hanna', specialties: ['Nails'], serviceIds: [] },
  ];
  const result = eligibleWorkers(workers, selected);
  assert.equal(mainService(selected).name, 'Albaso / Shuruba styling');
  assert.equal(result.fallback, true);
  assert.deepEqual(result.workers.map((w) => w.name), ['Meron', 'Tigist']);
  assert.equal(serviceTotals(selected).durationMin, 165);

  const preferred = eligibleWorkers([
    ...workers,
    { id: 5, name: 'Both', specialties: ['Hair', 'Makeup'], serviceIds: [] },
  ], selected);
  assert.equal(preferred.fallback, false);
  assert.deepEqual(preferred.workers.map((w) => w.name), ['Both']);

  const noneForMain = eligibleWorkers([workers[1], workers[3]], selected);
  assert.equal(noneForMain.fallback, true);
  assert.deepEqual(noneForMain.workers, []);
});


test('half-hour start 11:30 (Ethiopian 5:30) is accepted', () => {
  const parsed = createBookingSchema.parse({
    ...base, time: '11:30', serviceIds: [1, 7],
  });
  assert.equal(parsed.time, '11:30');
  assert.deepEqual(parsed.serviceIds, [1, 7]);
});
