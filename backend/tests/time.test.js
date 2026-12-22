'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidDate, isValidTime, normalizeTime, addMinutes, dayOfWeek,
  overlaps, generateSlots, SALON_TIMEZONE, isBookingSlotExpired,
  todayInTimezone, nowMinutesInTimezone,
} = require('../src/shared/time');

test('date and time validation reject impossible values', () => {
  assert.equal(isValidDate('2026-12-21'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('21-12-2026'), false);
  assert.equal(isValidTime('09:00'), true);
  assert.equal(isValidTime('24:00'), false);
  assert.equal(isValidTime('9:00'), false);
});

test('normalizeTime trims Postgres TIME seconds', () => {
  assert.equal(normalizeTime('09:00:00'), '09:00');
  assert.equal(normalizeTime('20:30:00'), '20:30');
});

test('addMinutes and dayOfWeek', () => {
  assert.equal(addMinutes('10:00', 150), '12:30');
  assert.equal(dayOfWeek('2026-12-20'), 0); // Sunday
  assert.equal(dayOfWeek('2026-12-21'), 1); // Monday
});

test('overlaps: touching edges are free, real overlaps block', () => {
  // A 10:00-12:30 braiding booking blocks 11:00 and 12:00 starts...
  assert.equal(overlaps('11:00', '12:00', '10:00', '12:30'), true);
  assert.equal(overlaps('12:00', '13:00', '10:00', '12:30'), true);
  // ...but a booking starting exactly when it ends is fine.
  assert.equal(overlaps('12:30', '13:30', '10:00', '12:30'), false);
  assert.equal(overlaps('09:00', '10:00', '10:00', '11:00'), false);
});

test('generateSlots respects opening hours and service duration', () => {
  const slots = generateSlots({
    openTime: '09:00', closeTime: '20:00', slotMinutes: 60, durationMin: 60,
  });
  assert.equal(slots.length, 11);
  assert.deepEqual(slots[0], { time: '09:00', endTime: '10:00' });
  assert.deepEqual(slots[slots.length - 1], { time: '19:00', endTime: '20:00' });

  // A 150-minute service cannot start at 19:00 in a salon closing at 20:00.
  const longSlots = generateSlots({
    openTime: '09:00', closeTime: '20:00', slotMinutes: 60, durationMin: 150,
  });
  assert.equal(longSlots[longSlots.length - 1].time, '17:00');
});

test('booking grace: current slot stays open through its whole hour', () => {
  // Stored European 13:00 is Ethiopian 7:00.
  const date = '2026-12-22';
  assert.equal(isBookingSlotExpired(date, '13:00', date, 13 * 60 + 17), false);
  assert.equal(isBookingSlotExpired(date, '13:00', date, 13 * 60 + 45), false);
  assert.equal(isBookingSlotExpired(date, '13:00', date, 13 * 60 + 59), false);
  assert.equal(isBookingSlotExpired(date, '13:00', date, 14 * 60), true);
  assert.equal(isBookingSlotExpired('2026-12-21', '13:00', date, 9 * 60), true);
  assert.equal(isBookingSlotExpired('2026-12-23', '13:00', date, 23 * 60), false);
});

test('booking grace uses Africa/Addis_Ababa, not server-local timezone', () => {
  assert.equal(SALON_TIMEZONE, 'Africa/Addis_Ababa');
  // 10:17 UTC is 13:17 in Addis Ababa (Ethiopian 7:17).
  const instant = new Date('2026-12-22T10:17:00Z');
  assert.equal(todayInTimezone(SALON_TIMEZONE, instant), '2026-12-22');
  assert.equal(nowMinutesInTimezone(SALON_TIMEZONE, instant), 13 * 60 + 17);
});
