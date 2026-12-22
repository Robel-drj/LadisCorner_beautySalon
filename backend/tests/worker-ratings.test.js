'use strict';

process.env.NODE_ENV = 'test';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  assertRatableBooking, sortRanking,
} = require('../src/modules/worker-ratings/worker-ratings.service');
const { createRatingSchema } = require('../src/modules/worker-ratings/worker-ratings.validation');

const finished = { phone: '0911 234 567', status: 'finished', workerId: '2' };

test('finished and released bookings can be rated with matching phone', () => {
  assert.equal(assertRatableBooking(finished, '0911234567'), finished);
  assert.equal(
    assertRatableBooking({ ...finished, status: 'released' }, '0911-234-567').status,
    'released',
  );
});

test('wrong phone or unknown code is rejected clearly', () => {
  assert.throws(() => assertRatableBooking(finished, '0911000000'),
    /No booking found with that code and phone/);
  assert.throws(() => assertRatableBooking(null, '0911234567'),
    /No booking found with that code and phone/);
});

test('not finished bookings cannot be rated yet', () => {
  for (const status of ['pending', 'confirmed', 'cancelled', 'no-show']) {
    assert.throws(() => assertRatableBooking({ ...finished, status }, '0911234567'),
      /after your appointment is finished/);
  }
});

test('rating validation requires 1-5 whole stars and caps comment', () => {
  const ok = createRatingSchema.parse({ code: 'LUL-ABC123', phone: '0911234567', stars: 5 });
  assert.equal(ok.comment, '');
  assert.equal(ok.displayName, '');
  assert.throws(() => createRatingSchema.parse({ code: 'LUL-ABC123', phone: '0911234567', stars: 0 }));
  assert.throws(() => createRatingSchema.parse({ code: 'LUL-ABC123', phone: '0911234567', stars: 6 }));
  assert.throws(() => createRatingSchema.parse({ code: 'LUL-ABC123', phone: '0911234567', stars: 4.5 }));
  assert.throws(() => createRatingSchema.parse({
    code: 'LUL-ABC123', phone: '0911234567', stars: 5, comment: 'x'.repeat(501),
  }));
});

test('ranking sorts by average then rating count (best worker first)', () => {
  const ranked = sortRanking([
    { name: 'A', ratingAverage: 4.5, ratingCount: 10 },
    { name: 'B', ratingAverage: 5, ratingCount: 1 },
    { name: 'C', ratingAverage: 4.5, ratingCount: 20 },
    { name: 'D', ratingAverage: 0, ratingCount: 0 },
  ]);
  assert.deepEqual(ranked.map((w) => w.name), ['B', 'C', 'A', 'D']);
});
