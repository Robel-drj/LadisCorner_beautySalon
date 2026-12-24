// Regression tests for the live "all package times disabled" bug.
// Run: npm test   (node --test, Node >= 22 strips the TS types)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canWorkerDoService, workerAvailableForSlot }
  from '../src/app/features/booking/booking-logic.ts';

// Live data shape 2026-12-24: salon 08:00-20:00, Bride full package
// 240 min, Branch 1 workers linked to the package by serviceIds and
// with NO days/startTime/endTime fields at all.
const bridePackage = { id: '31', category: 'Bridal & Packages' };
const meron = { specialties: ['Hair'], serviceIds: ['31', '32'] };

test('worker linked by serviceIds can do the package even if specialties differ', () => {
  assert.equal(canWorkerDoService(meron, bridePackage), true);
});

test('specialties decide when the worker is not linked to the service', () => {
  assert.equal(canWorkerDoService(
    { specialties: ['Bridal & Packages'], serviceIds: [] }, bridePackage), true);
  assert.equal(canWorkerDoService(
    { specialties: ['Nails'], serviceIds: ['9'] }, bridePackage), false);
});

test('worker with no links and no specialties can do everything', () => {
  assert.equal(canWorkerDoService({ specialties: [], serviceIds: [] }, bridePackage), true);
  assert.equal(canWorkerDoService({}, bridePackage), true);
});

test('missing/empty days means every salon open day (the all-disabled bug)', () => {
  for (const days of [undefined, null, []]) {
    assert.equal(workerAvailableForSlot({ days },
      { day: 5, time: '08:00', durationMin: 240, salonOpen: '08:00', salonClose: '20:00' }), true);
  }
});

test('missing worker hours follow salon hours, so 08:00 start works when salon opens 08:00', () => {
  assert.equal(workerAvailableForSlot({},
    { day: 5, time: '08:00', durationMin: 240, salonOpen: '08:00', salonClose: '20:00' }), true);
  // 240-min package starting 17:00 would finish 21:00, after closing.
  assert.equal(workerAvailableForSlot({},
    { day: 5, time: '17:00', durationMin: 240, salonOpen: '08:00', salonClose: '20:00' }), false);
  // Last Bride package start is 16:00.
  assert.equal(workerAvailableForSlot({},
    { day: 5, time: '16:00', durationMin: 240, salonOpen: '08:00', salonClose: '20:00' }), true);
});

test('Sunday salon hours 10:00-18:00 are respected', () => {
  const sunday = { day: 0, durationMin: 240, salonOpen: '10:00', salonClose: '18:00' };
  assert.equal(workerAvailableForSlot({}, { ...sunday, time: '08:00' }), false);
  assert.equal(workerAvailableForSlot({}, { ...sunday, time: '10:00' }), true);
  assert.equal(workerAvailableForSlot({}, { ...sunday, time: '14:00' }), true);
  assert.equal(workerAvailableForSlot({}, { ...sunday, time: '15:00' }), false);
});

test('explicit worker days/hours still win over salon defaults', () => {
  const w = { days: [1, 2, 3], startTime: '09:00', endTime: '17:00' };
  assert.equal(workerAvailableForSlot(w,
    { day: 5, time: '10:00', durationMin: 60, salonOpen: '08:00', salonClose: '20:00' }), false);
  assert.equal(workerAvailableForSlot(w,
    { day: 1, time: '08:00', durationMin: 60, salonOpen: '08:00', salonClose: '20:00' }), false);
  assert.equal(workerAvailableForSlot(w,
    { day: 1, time: '16:00', durationMin: 60, salonOpen: '08:00', salonClose: '20:00' }), true);
});

import { canWorkerDoAllServices, formatDuration, selectedServiceTotals }
  from '../src/app/features/booking/booking-logic.ts';

test('multi-package total: Bride + Weekend glow = 10,900 birr, 6 hours', () => {
  const totals = selectedServiceTotals([
    { id: '15', name: "Bride's full package", category: 'Bridal & Packages', price: 8500, durationMin: 240 },
    { id: '18', name: 'Weekend glow package', category: 'Bridal & Packages', price: 2400, durationMin: 120 },
  ]);
  assert.equal(totals.totalPrice, 10900);
  assert.equal(totals.durationMin, 360);
  assert.equal(formatDuration(totals.durationMin), '6 hours');
  assert.equal(totals.label, "Bride's full package + Weekend glow package");
});

test('worker must be capable of ALL selected packages', () => {
  const packages = [
    { id: '15', category: 'Bridal & Packages' },
    { id: '18', category: 'Bridal & Packages' },
  ];
  assert.equal(canWorkerDoAllServices(
    { specialties: ['Hair'], serviceIds: ['15', '18'] }, packages), true);
  assert.equal(canWorkerDoAllServices(
    { specialties: ['Hair'], serviceIds: ['15'] }, packages), false);
  assert.equal(canWorkerDoAllServices(
    { specialties: ['Bridal & Packages'], serviceIds: [] }, packages), true);
});

test('combined 6-hour package last start is 14:00 for 08:00-20:00 salon', () => {
  const slot = { day: 5, durationMin: 360, salonOpen: '08:00', salonClose: '20:00' };
  assert.equal(workerAvailableForSlot({}, { ...slot, time: '14:00' }), true);
  assert.equal(workerAvailableForSlot({}, { ...slot, time: '15:00' }), false);
});

test('cross-category multi-select totals Hair + Makeup + Nails + package', () => {
  const selected = [
    { id: '5', name: 'Hair colour', category: 'Hair', price: 2200, durationMin: 90 },
    { id: '7', name: 'Party makeup', category: 'Makeup', price: 1800, durationMin: 60 },
    { id: '11', name: 'Gel polish', category: 'Nails', price: 800, durationMin: 45 },
    { id: '18', name: 'Weekend glow package', category: 'Bridal & Packages', price: 2400, durationMin: 120 },
  ];
  const totals = selectedServiceTotals(selected);
  assert.equal(totals.totalPrice, 7200);
  assert.equal(totals.durationMin, 315);
  assert.equal(formatDuration(totals.durationMin), '5h 15m');
  assert.equal(canWorkerDoAllServices(
    { specialties: ['Hair', 'Makeup', 'Nails'], serviceIds: ['18'] }, selected), true);
  assert.equal(canWorkerDoAllServices(
    { specialties: ['Hair', 'Makeup'], serviceIds: ['18'] }, selected), false);
});

import { eligibleWorkers, mainService }
  from '../src/app/features/booking/booking-logic.ts';

test('Albaso + Everyday makeup: longest service chooses main worker', () => {
  const selected = [
    { id: '1', name: 'Albaso / Shuruba styling', category: 'Hair', price: 1800, durationMin: 120 },
    { id: '7', name: 'Everyday makeup', category: 'Makeup', price: 1200, durationMin: 45 },
  ];
  const workers = [
    { id: 'meron', specialties: ['Hair', 'Bridal & Packages'], serviceIds: [] },
    { id: 'selam', specialties: ['Makeup', 'Bridal & Packages'], serviceIds: [] },
    { id: 'tigist', specialties: ['Hair'], serviceIds: [] },
    { id: 'hanna', specialties: ['Nails'], serviceIds: [] },
  ];
  const result = eligibleWorkers(workers, selected);
  assert.equal(mainService(selected).name, 'Albaso / Shuruba styling');
  assert.equal(result.fallback, true);
  assert.deepEqual(result.workers.map((w) => w.id), ['meron', 'tigist']);
  assert.equal(selectedServiceTotals(selected).durationMin, 165);
});

test('all-capable worker is preferred over longest-service fallback', () => {
  const selected = [
    { id: '1', name: 'Albaso / Shuruba styling', category: 'Hair', price: 1800, durationMin: 120 },
    { id: '7', name: 'Everyday makeup', category: 'Makeup', price: 1200, durationMin: 45 },
  ];
  const result = eligibleWorkers([
    { id: 'hair-only', specialties: ['Hair'], serviceIds: [] },
    { id: 'both', specialties: ['Hair', 'Makeup'], serviceIds: [] },
  ], selected);
  assert.equal(result.fallback, false);
  assert.deepEqual(result.workers.map((w) => w.id), ['both']);
});

test('main service tie: higher price, then first selected; single unchanged', () => {
  const a = { id: 'a', name: 'A', category: 'Hair', price: 100, durationMin: 60 };
  const b = { id: 'b', name: 'B', category: 'Makeup', price: 200, durationMin: 60 };
  const c = { id: 'c', name: 'C', category: 'Nails', price: 200, durationMin: 60 };
  assert.equal(mainService([a, b, c]).id, 'b');
  assert.equal(mainService([b, c]).id, 'b');
  const single = eligibleWorkers([
    { id: 'hair', specialties: ['Hair'], serviceIds: [] },
    { id: 'makeup', specialties: ['Makeup'], serviceIds: [] },
  ], [a]);
  assert.equal(single.fallback, false);
  assert.deepEqual(single.workers.map((w) => w.id), ['hair']);
});


import {
  bookingStartTimes, bookingStepMinutes, bookingWindow,
  isBookingSlotExpired, lastBookingStart, timeRangesOverlap,
} from '../src/app/features/booking/booking-logic.ts';

test('half-hour starts: legacy 60 capped at 30, smaller step respected', () => {
  assert.equal(bookingStepMinutes(60), 30);
  assert.equal(bookingStepMinutes(15), 15);
  assert.deepEqual(bookingStartTimes('08:00', '10:00', 60),
    ['08:00', '08:30', '09:00', '09:30']);
});

test('Ethiopian 5:30 + 2h45 finishes 8:15, next booking 8:30', () => {
  // Stored European times: 11:30 start, 14:15 finish, 14:30 next.
  assert.deepEqual(bookingWindow({
    time: '11:30', durationMin: 165, slotMinutes: 60, openTime: '08:00',
  }), {
    time: '11:30', durationMin: 165, endTime: '14:15',
    finishTime: '14:15', nextAvailableTime: '14:30', slotMinutes: 30,
  });
  // Existing 11:30-14:15 blocks overlapping starts; 14:30 is free.
  assert.equal(timeRangesOverlap('14:00', '15:00', '11:30', '14:15'), true);
  assert.equal(timeRangesOverlap('14:30', '15:30', '11:30', '14:15'), false);
  assert.equal(timeRangesOverlap('10:30', '11:30', '11:30', '14:15'), false);
});

test('half-hour expiry: 5:00 until 5:30, 5:30 until 6:00 Ethiopian', () => {
  const date = '2026-12-25';
  assert.equal(isBookingSlotExpired(date, '11:00', date, 11 * 60 + 29, 60), false);
  assert.equal(isBookingSlotExpired(date, '11:00', date, 11 * 60 + 30, 60), true);
  assert.equal(isBookingSlotExpired(date, '11:30', date, 11 * 60 + 59, 30), false);
  assert.equal(isBookingSlotExpired(date, '11:30', date, 12 * 60, 30), true);
});

test('last start before closing: 2h45 in 08:00-20:00 salon ends by 17:00 start', () => {
  // 17:00 European = 11:00 Ethiopian; 11:30 Ethiopian would finish
  // 2:15 evening, after 2:00 evening / 20:00 closing.
  assert.equal(lastBookingStart({
    openTime: '08:00', closeTime: '20:00', durationMin: 165, slotMinutes: 30,
  }), '17:00');
  // 90-min selection: last start 18:30 European = 12:30 Ethiopian,
  // so Ethiopian 1:00 and 1:30 evening starts are disabled.
  assert.equal(lastBookingStart({
    openTime: '08:00', closeTime: '20:00', durationMin: 90, slotMinutes: 30,
  }), '18:30');
  // Exact fit and too-long selection.
  assert.equal(lastBookingStart({
    openTime: '10:00', closeTime: '18:00', durationMin: 480, slotMinutes: 30,
  }), '10:00');
  assert.equal(lastBookingStart({
    openTime: '10:00', closeTime: '18:00', durationMin: 510, slotMinutes: 30,
  }), null);
});
