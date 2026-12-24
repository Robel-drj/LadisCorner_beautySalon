'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidDate, isValidTime, normalizeTime, addMinutes, dayOfWeek,
  overlaps, generateSlots, SALON_TIMEZONE, isBookingSlotExpired,
  bookingStepMinutes, bookingWindow,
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

test('generateSlots: half-hour starts, finish and next booking', () => {
  // Legacy owner setting 60 is capped at 30; smaller 15 is respected.
  assert.equal(bookingStepMinutes(60), 30);
  assert.equal(bookingStepMinutes(30), 30);
  assert.equal(bookingStepMinutes(15), 15);
  assert.equal(bookingStepMinutes(undefined), 30);

  const slots = generateSlots({
    openTime: '08:00', closeTime: '20:00', slotMinutes: 60, durationMin: 60,
  });
  assert.deepEqual(slots.slice(0, 3).map((slot) => slot.time),
    ['08:00', '08:30', '09:00']);
  assert.equal(slots[slots.length - 1].time, '19:00');
  assert.equal(slots[slots.length - 1].finishTime, '20:00');

  // Ethiopian 5:30 is stored 11:30. +2h45 finishes Ethiopian 8:15
  // (14:15), so the next booking can start Ethiopian 8:30 (14:30).
  assert.deepEqual(bookingWindow({
    time: '11:30', durationMin: 165, slotMinutes: 60, openTime: '08:00',
  }), {
    time: '11:30', durationMin: 165, endTime: '14:15',
    finishTime: '14:15', nextAvailableTime: '14:30', slotMinutes: 30,
  });

  // Existing 11:30-14:15 blocks overlapping starts; 14:30 is free.
  const daySlots = generateSlots({
    openTime: '08:00', closeTime: '20:00', slotMinutes: 30, durationMin: 60,
  });
  const blocked = (time) => {
    const slot = daySlots.find((item) => item.time === time);
    return overlaps(slot.time, slot.finishTime, '11:30', '14:15');
  };
  assert.equal(blocked('11:00'), true);
  assert.equal(blocked('14:00'), true);
  assert.equal(blocked('14:30'), false);

  // A 150-minute service cannot start at 17:30 in a salon closing 20:00;
  // last start 17:30 would finish 20:00 exactly, so it is offered, and
  // 18:00 is not.
  const longSlots = generateSlots({
    openTime: '09:00', closeTime: '20:00', slotMinutes: 60, durationMin: 150,
  });
  assert.equal(longSlots[longSlots.length - 1].time, '17:30');
  assert.equal(longSlots[longSlots.length - 1].finishTime, '20:00');
});

test('booking grace: start stays open until next half-hour boundary', () => {
  // Stored European 11:00/11:30 are Ethiopian 5:00/5:30.
  const date = '2026-12-22';
  assert.equal(isBookingSlotExpired(date, '11:00', date, 11 * 60 + 29, 60), false);
  assert.equal(isBookingSlotExpired(date, '11:00', date, 11 * 60 + 30, 60), true);
  assert.equal(isBookingSlotExpired(date, '11:30', date, 11 * 60 + 59, 30), false);
  assert.equal(isBookingSlotExpired(date, '11:30', date, 12 * 60, 30), true);
  // Smaller owner step expires at its own boundary.
  assert.equal(isBookingSlotExpired(date, '11:30', date, 11 * 60 + 44, 15), false);
  assert.equal(isBookingSlotExpired(date, '11:30', date, 11 * 60 + 45, 15), true);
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
