'use strict';

const { query } = require('../../config/db');
const { normalizeDate, normalizeTime } = require('../../shared/time');
const { idToString } = require('../../shared/utils');

const COLUMNS = `
  r.id, r.booking_id AS "bookingId", r.worker_id AS "workerId", r.stars,
  r.comment, r.display_name AS "displayName", r.is_hidden AS hidden,
  r.created_at AS "createdAt", r.updated_at AS "updatedAt",
  w.name AS "workerName", s.name AS "serviceName",
  b.customer_name AS "customerName", b.booking_date AS "bookingDate",
  b.start_time::text AS "bookingTime", b.booking_code AS "bookingCode"`;

const FROM = `
  FROM worker_ratings r
  JOIN workers w ON w.id = r.worker_id
  JOIN bookings b ON b.id = r.booking_id
  JOIN services s ON s.id = b.service_id`;

function serialize(row) {
  if (!row) return null;
  return {
    ...row,
    id: idToString(row.id),
    bookingId: idToString(row.bookingId),
    workerId: idToString(row.workerId),
    stars: Number(row.stars),
    bookingDate: normalizeDate(row.bookingDate),
    bookingTime: normalizeTime(row.bookingTime),
  };
}

/** Insert or update the one rating allowed per booking. Owner hide state is kept. */
async function upsertRating({ bookingId, workerId, stars, comment, displayName }) {
  const { rows } = await query(
    `INSERT INTO worker_ratings (booking_id, worker_id, stars, comment, display_name)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (booking_id) DO UPDATE SET
       worker_id = EXCLUDED.worker_id, stars = EXCLUDED.stars,
       comment = EXCLUDED.comment, display_name = EXCLUDED.display_name,
       updated_at = now()
     RETURNING id`,
    [bookingId, workerId, stars, comment, displayName],
  );
  return getRatingById(rows[0].id);
}

async function getRatingById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} ${FROM} WHERE r.id = $1`, [id]);
  return serialize(rows[0]);
}

async function aggregateForWorker(workerId) {
  const { rows } = await query(
    `SELECT COALESCE(ROUND(AVG(stars)::numeric, 1), 0) AS average,
            COUNT(*)::int AS count
       FROM worker_ratings WHERE worker_id = $1 AND is_hidden = false`,
    [workerId],
  );
  return { ratingAverage: Number(rows[0].average), ratingCount: Number(rows[0].count) };
}

/** Every worker ranked best first: average, then number of ratings. */
async function ranking() {
  const { rows } = await query(
    `SELECT w.id, w.name, w.role, w.image_url AS "imageUrl", w.is_active AS active,
            COALESCE(ROUND(AVG(r.stars) FILTER (WHERE NOT r.is_hidden)::numeric, 1), 0) AS "ratingAverage",
            COUNT(r.id) FILTER (WHERE NOT r.is_hidden)::int AS "ratingCount",
            COUNT(r.id)::int AS "totalRatings"
       FROM workers w
       LEFT JOIN worker_ratings r ON r.worker_id = w.id
      GROUP BY w.id
      ORDER BY "ratingAverage" DESC, "ratingCount" DESC, w.sort_order, w.id`,
  );
  return rows.map((row) => ({
    ...row,
    id: idToString(row.id),
    ratingAverage: Number(row.ratingAverage),
    ratingCount: Number(row.ratingCount),
    totalRatings: Number(row.totalRatings),
  }));
}

async function recentRatings(limit = 50) {
  const { rows } = await query(
    `SELECT ${COLUMNS} ${FROM} ORDER BY r.updated_at DESC, r.id DESC LIMIT $1`,
    [limit],
  );
  return rows.map(serialize);
}

async function setHidden(id, hidden) {
  const { rowCount } = await query(
    'UPDATE worker_ratings SET is_hidden = $2, updated_at = now() WHERE id = $1',
    [id, hidden],
  );
  return rowCount > 0 ? getRatingById(id) : null;
}

async function deleteRating(id) {
  const { rowCount } = await query('DELETE FROM worker_ratings WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  upsertRating, getRatingById, aggregateForWorker, ranking,
  recentRatings, setHidden, deleteRating, serialize,
};
