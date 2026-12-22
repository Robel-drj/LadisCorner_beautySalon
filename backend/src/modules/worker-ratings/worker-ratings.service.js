'use strict';

const { badRequest, notFound } = require('../../shared/errors');
const { normalizePhone } = require('../../shared/utils');
const bookingsRepository = require('../bookings/bookings.repository');
const repository = require('./worker-ratings.repository');

const RATABLE_STATUSES = ['finished', 'released'];

/**
 * A customer may rate only their own finished appointment.
 * Wrong code/phone gives one clear message (never reveals which was wrong).
 */
function assertRatableBooking(booking, phone) {
  if (!booking || normalizePhone(booking.phone) !== normalizePhone(phone)) {
    throw notFound('No booking found with that code and phone number. Check both and try again.');
  }
  if (!RATABLE_STATUSES.includes(booking.status)) {
    throw badRequest(
      'You can rate your worker after your appointment is finished. '
      + 'Please come back after your visit.',
    );
  }
  return booking;
}

/** Best first: higher average, then more ratings. */
function sortRanking(workers) {
  return [...workers].sort((a, b) => (b.ratingAverage - a.ratingAverage)
    || (b.ratingCount - a.ratingCount));
}

async function rateWorker({ code, phone, stars, comment, displayName }) {
  const booking = assertRatableBooking(
    await bookingsRepository.getBookingByCode(code), phone,
  );
  const rating = await repository.upsertRating({
    bookingId: booking.id,
    workerId: booking.workerId, // worker comes from the booking, never the form
    stars,
    comment: comment || '',
    displayName: displayName || '',
  });
  const aggregate = await repository.aggregateForWorker(booking.workerId);
  return {
    ok: true,
    message: `Thank you! Your ${stars}-star rating for ${rating.workerName} is saved.`,
    rating,
    worker: { id: String(booking.workerId), name: rating.workerName, ...aggregate },
  };
}

async function ownerOverview() {
  const [ranking, recent] = await Promise.all([
    repository.ranking(),
    repository.recentRatings(50),
  ]);
  return {
    ranking: sortRanking(ranking),
    totalRatings: ranking.reduce((sum, w) => sum + w.totalRatings, 0),
    visibleRatings: ranking.reduce((sum, w) => sum + w.ratingCount, 0),
    recent,
  };
}

async function setHidden(id, hidden) {
  const rating = await repository.setHidden(id, hidden);
  if (!rating) throw notFound('Rating not found.');
  return rating;
}

async function deleteRating(id) {
  if (!(await repository.deleteRating(id))) throw notFound('Rating not found.');
  return { ok: true, id: String(id) };
}

module.exports = {
  RATABLE_STATUSES, assertRatableBooking, sortRanking,
  rateWorker, ownerOverview, setHidden, deleteRating,
};
