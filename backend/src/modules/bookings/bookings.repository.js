'use strict';

const { query } = require('../../config/db');
const { insertRow, updateRowById } = require('../../shared/dbHelpers');
const { normalizeDate, normalizeTime } = require('../../shared/time');
const { idToString } = require('../../shared/utils');
const { HELD_STATUSES } = require('./bookings.constants');

const COLUMNS = `
  id, booking_code AS code, service_id AS "serviceId", worker_id AS "workerId",
  branch_id AS "branchId",
  booking_date AS date, start_time::text AS time, end_time::text AS "endTime",
  duration_minutes AS "durationMin", customer_name AS "customerName",
  customer_phone AS phone, customer_email AS email, status, notes, source,
  is_walk_in AS "walkIn", total_price AS "totalPrice", currency,
  created_at AS "createdAt", updated_at AS "updatedAt", cancelled_at AS "cancelledAt"`;

const SELECT_COLUMNS = `${COLUMNS},
  COALESCE(
    (SELECT string_agg(bs.service_name, ' + ' ORDER BY bs.sort_order, bs.id)
       FROM booking_services bs WHERE bs.booking_id = bookings.id),
    (SELECT s.name FROM services s WHERE s.id = bookings.service_id)
  ) AS "serviceName",
  COALESCE(
    (SELECT string_agg(bs.service_name, ' + ' ORDER BY bs.sort_order, bs.id)
       FROM booking_services bs WHERE bs.booking_id = bookings.id),
    (SELECT s.name FROM services s WHERE s.id = bookings.service_id)
  ) AS "serviceNames",
  COALESCE(
    (SELECT array_agg(bs.service_id ORDER BY bs.sort_order, bs.id)
       FROM booking_services bs WHERE bs.booking_id = bookings.id),
    ARRAY[bookings.service_id]
  ) AS "serviceIds",
  COALESCE(
    (SELECT jsonb_agg(jsonb_build_object(
              'id', bs.service_id::text,
              'serviceId', bs.service_id::text,
              'name', bs.service_name,
              'category', bs.category,
              'price', bs.price,
              'durationMin', bs.duration_minutes
            ) ORDER BY bs.sort_order, bs.id)
       FROM booking_services bs WHERE bs.booking_id = bookings.id),
    '[]'::jsonb
  ) AS services,
  (SELECT w.name FROM workers w WHERE w.id = bookings.worker_id) AS "workerName",
  (SELECT b.name FROM branches b WHERE b.id = bookings.branch_id) AS "branchName",
  (SELECT f.id FROM finance_entries f WHERE f.booking_id = bookings.id) AS "financeEntryId",
  (SELECT f.status FROM finance_entries f WHERE f.booking_id = bookings.id) AS "paymentStatus",
  (SELECT f.amount + f.tip_amount FROM finance_entries f WHERE f.booking_id = bookings.id) AS "paymentTotal",
  (SELECT f.amount_paid - f.refunded_amount FROM finance_entries f WHERE f.booking_id = bookings.id) AS "amountPaid",
  (SELECT CASE WHEN f.status IN ('void','refund_due','refunded') THEN 0
               ELSE GREATEST(f.amount + f.tip_amount - (f.amount_paid - f.refunded_amount), 0) END
     FROM finance_entries f WHERE f.booking_id = bookings.id) AS "balanceDue",
  (SELECT CASE WHEN f.full_refund_due
               THEN GREATEST(f.amount_paid - f.refunded_amount, 0)
               ELSE GREATEST(f.amount_paid - f.refunded_amount - (f.amount + f.tip_amount), 0) END
     FROM finance_entries f WHERE f.booking_id = bookings.id) AS "refundDue"`;

const FIELD_MAP = {
  code: 'booking_code', serviceId: 'service_id', workerId: 'worker_id',
  branchId: 'branch_id',
  date: 'booking_date', time: 'start_time', endTime: 'end_time',
  durationMin: 'duration_minutes', customerName: 'customer_name',
  phone: 'customer_phone', email: 'customer_email', status: 'status',
  notes: 'notes', source: 'source', walkIn: 'is_walk_in',
  totalPrice: 'total_price', currency: 'currency', cancelledAt: 'cancelled_at',
};

function serialize(row) {
  if (!row) return null;
  const services = Array.isArray(row.services) ? row.services.map((item) => ({
    ...item,
    id: idToString(item.id ?? item.serviceId),
    serviceId: idToString(item.serviceId ?? item.id),
    price: Number(item.price || 0),
    durationMin: Number(item.durationMin || 0),
  })) : [];
  const serviceIds = Array.isArray(row.serviceIds) && row.serviceIds.length
    ? row.serviceIds.map((id) => idToString(id)).filter(Boolean)
    : (services.length ? services.map((item) => item.serviceId)
      : [idToString(row.serviceId)].filter(Boolean));
  // Main service = longest selected item (tie: higher price, then
  // first selected). The booking worker is that service's main worker.
  let main = null;
  for (const item of services) {
    if (!main || item.durationMin > main.durationMin
      || (item.durationMin === main.durationMin && item.price > main.price)) {
      main = item;
    }
  }
  return {
    ...row,
    mainServiceId: main ? main.serviceId : idToString(row.serviceId),
    mainServiceName: main ? main.name : (row.serviceName || null),
    mainServiceDurationMin: main ? main.durationMin : null,
    id: idToString(row.id),
    serviceId: idToString(row.serviceId),
    serviceIds,
    services,
    serviceNames: row.serviceNames || row.serviceName || null,
    workerId: idToString(row.workerId),
    branchId: idToString(row.branchId),
    branchName: row.branchName ?? null,
    date: normalizeDate(row.date),
    time: normalizeTime(row.time),
    endTime: normalizeTime(row.endTime),
    totalPrice: row.totalPrice === null ? null : Number(row.totalPrice),
    financeEntryId: idToString(row.financeEntryId ?? null),
    paymentStatus: row.paymentStatus ?? null,
    paymentTotal: row.paymentTotal == null ? null : Number(row.paymentTotal),
    amountPaid: row.amountPaid == null ? null : Number(row.amountPaid),
    balanceDue: row.balanceDue == null ? null : Number(row.balanceDue),
    refundDue: row.refundDue == null ? null : Number(row.refundDue),
  };
}

async function listBookings(filters = {}) {
  const conditions = [];
  const params = [];
  const add = (condition, value) => { params.push(value); conditions.push(`${condition} $${params.length}`); };
  if (filters.date) add('booking_date =', filters.date);
  if (filters.from) add('booking_date >=', filters.from);
  if (filters.to) add('booking_date <=', filters.to);
  if (filters.status) add('status =', filters.status);
  if (filters.workerId && filters.workerId !== 'any') add('worker_id =', filters.workerId);
  if (filters.branchId) add('branch_id =', filters.branchId);
  if (filters.serviceId) {
    params.push(filters.serviceId);
    conditions.push(`(service_id = $${params.length} OR EXISTS (
      SELECT 1 FROM booking_services bs
       WHERE bs.booking_id = bookings.id AND bs.service_id = $${params.length}))`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    conditions.push(`(customer_name ILIKE $${params.length}
      OR customer_phone ILIKE $${params.length}
      OR booking_code ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${SELECT_COLUMNS} FROM bookings ${where}
      ORDER BY booking_date, start_time, id`,
    params,
  );
  return rows.map(serialize);
}

async function getBookingById(id, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${SELECT_COLUMNS} FROM bookings WHERE id = $1`, [id],
  );
  return serialize(rows[0]);
}

async function getBookingByCode(code, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${SELECT_COLUMNS} FROM bookings WHERE upper(booking_code) = upper($1)`, [code],
  );
  return serialize(rows[0]);
}

async function insertBooking(client, data) {
  const row = await insertRow(client, 'bookings', FIELD_MAP, data, COLUMNS);
  return serialize(row);
}

async function updateBooking(client, id, data) {
  const row = await updateRowById(client, 'bookings', id, FIELD_MAP, data, COLUMNS);
  return serialize(row);
}

async function listBookingServices(bookingId, db = { query }) {
  const { rows } = await db.query(
    `SELECT service_id AS "serviceId", service_name AS name, category,
            price, duration_minutes AS "durationMin", sort_order AS "sortOrder"
       FROM booking_services WHERE booking_id = $1
      ORDER BY sort_order, id`,
    [bookingId],
  );
  return rows.map((row) => ({
    ...row,
    id: idToString(row.serviceId),
    serviceId: idToString(row.serviceId),
    price: Number(row.price || 0),
    durationMin: Number(row.durationMin || 0),
  }));
}

async function replaceBookingServices(client, bookingId, services) {
  await client.query('DELETE FROM booking_services WHERE booking_id = $1', [bookingId]);
  for (const [index, service] of services.entries()) {
    // eslint-disable-next-line no-await-in-loop
    await client.query(
      `INSERT INTO booking_services (
         booking_id, service_id, service_name, category, price,
         duration_minutes, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [bookingId, Number(service.id ?? service.serviceId), service.name,
        service.category || '', Number(service.price || 0),
        Number(service.durationMin), index],
    );
  }
  return listBookingServices(bookingId, client);
}

async function deleteBooking(id, db = { query }) {
  const { rowCount } = await db.query('DELETE FROM bookings WHERE id = $1', [id]);
  return rowCount > 0;
}

/** Lock a booking row inside a transaction so moves/status changes serialise. */
async function lockBooking(client, id) {
  const { rows } = await client.query(
    `SELECT ${COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`, [id],
  );
  return serialize(rows[0]);
}

const WORKER_LOCK_COLUMNS = `
  id, name, specialties, is_active AS active, branch_id AS "branchId",
  (SELECT b.is_active FROM branches b WHERE b.id = workers.branch_id) AS "branchActive",
  (SELECT b.name FROM branches b WHERE b.id = workers.branch_id) AS "branchName"`;

/** Lock one worker row; concurrent bookings for that worker queue behind it. */
async function lockWorker(client, workerId) {
  const { rows } = await client.query(
    `SELECT ${WORKER_LOCK_COLUMNS} FROM workers WHERE id = $1 FOR UPDATE`,
    [workerId],
  );
  return rows[0] || null;
}

/** Lock every active worker (id order) when the customer picks "any available". */
async function lockActiveWorkers(client) {
  const { rows } = await client.query(
    `SELECT ${WORKER_LOCK_COLUMNS} FROM workers
      WHERE is_active = true ORDER BY id FOR UPDATE`,
  );
  return rows;
}

async function workerServiceIds(client, workerId) {
  const { rows } = await client.query(
    'SELECT service_id AS "serviceId" FROM worker_services WHERE worker_id = $1',
    [workerId],
  );
  return rows.map((row) => Number(row.serviceId));
}

/** Active (slot-holding) bookings overlapping [start, end) for one worker. */
async function findOverlappingBookings(db, { workerId, date, start, end, excludeId }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM bookings
      WHERE worker_id = $1 AND booking_date = $2
        AND status = ANY($3::text[])
        AND start_time < $5::time AND end_time > $4::time
        AND ($6::bigint IS NULL OR id <> $6)
      ORDER BY start_time`,
    [workerId, date, HELD_STATUSES, start, end, excludeId || null],
  );
  return rows.map(serialize);
}

/** Blocked slots overlapping [start, end); worker_id NULL blocks everyone. */
async function findOverlappingBlockedSlots(db, { workerId, date, start, end }) {
  const { rows } = await db.query(
    `SELECT id, worker_id AS "workerId", block_date AS date,
            start_time::text AS time, end_time::text AS "endTime", reason
       FROM blocked_slots
      WHERE block_date = $1
        AND (worker_id IS NULL OR worker_id = $2)
        AND start_time < $4::time AND end_time > $3::time
      ORDER BY start_time`,
    [date, workerId, start, end],
  );
  return rows;
}

async function listActiveBookingsForDate(date) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM bookings
      WHERE booking_date = $1 AND status = ANY($2::text[]) ORDER BY start_time`,
    [date, HELD_STATUSES],
  );
  return rows.map(serialize);
}

// ---- Blocked slots -------------------------------------------------------

const BLOCKED_COLUMNS = `
  id, worker_id AS "workerId", block_date AS date, start_time::text AS time,
  end_time::text AS "endTime", reason, created_at AS "createdAt", updated_at AS "updatedAt"`;

function serializeBlocked(row) {
  if (!row) return null;
  // Main service = longest selected item (tie: higher price, then
  // first selected). The booking worker is that service's main worker.
  let main = null;
  for (const item of services) {
    if (!main || item.durationMin > main.durationMin
      || (item.durationMin === main.durationMin && item.price > main.price)) {
      main = item;
    }
  }
  return {
    ...row,
    mainServiceId: main ? main.serviceId : idToString(row.serviceId),
    mainServiceName: main ? main.name : (row.serviceName || null),
    mainServiceDurationMin: main ? main.durationMin : null,
    id: idToString(row.id),
    workerId: row.workerId === null ? 'any' : idToString(row.workerId),
    date: normalizeDate(row.date),
    time: normalizeTime(row.time),
    endTime: normalizeTime(row.endTime),
  };
}

async function listBlockedSlots(filters = {}) {
  const conditions = [];
  const params = [];
  const add = (condition, value) => { params.push(value); conditions.push(`${condition} $${params.length}`); };
  if (filters.date) add('block_date =', filters.date);
  if (filters.from) add('block_date >=', filters.from);
  if (filters.to) add('block_date <=', filters.to);
  if (filters.workerId && filters.workerId !== 'any') {
    params.push(filters.workerId);
    conditions.push(`(worker_id IS NULL OR worker_id = $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${BLOCKED_COLUMNS} FROM blocked_slots ${where}
      ORDER BY block_date, start_time, id`,
    params,
  );
  return rows.map(serializeBlocked);
}

async function listBlockedSlotsForDate(date) {
  const { rows } = await query(
    `SELECT ${BLOCKED_COLUMNS} FROM blocked_slots WHERE block_date = $1 ORDER BY start_time`,
    [date],
  );
  return rows.map(serializeBlocked);
}

async function createBlockedSlot(data) {
  const row = await insertRow({ query }, 'blocked_slots', {
    workerId: 'worker_id', date: 'block_date', time: 'start_time',
    endTime: 'end_time', reason: 'reason',
  }, data, BLOCKED_COLUMNS);
  return serializeBlocked(row);
}

async function deleteBlockedSlot(id) {
  const { rowCount } = await query('DELETE FROM blocked_slots WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  serialize, listBookings, getBookingById, getBookingByCode, insertBooking,
  updateBooking, listBookingServices, replaceBookingServices,
  deleteBooking, lockBooking, lockWorker, lockActiveWorkers,
  workerServiceIds, findOverlappingBookings, findOverlappingBlockedSlots,
  listActiveBookingsForDate, listBlockedSlots, listBlockedSlotsForDate,
  createBlockedSlot, deleteBlockedSlot,
};
