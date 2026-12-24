'use strict';

const { query } = require('../../config/db');
const { normalizeDate } = require('../../shared/time');
const { idToString } = require('../../shared/utils');

const ENTRY_COLUMNS = `
  e.id, e.entry_type AS "entryType", e.source, e.booking_id AS "bookingId",
  e.service_id AS "serviceId", e.branch_id AS "branchId", e.worker_id AS "workerId",
  e.recurring_id AS "recurringId", e.recurring_period AS "recurringPeriod",
  e.entry_date AS "entryDate", e.category, e.amount, e.tip_amount AS "tipAmount",
  e.amount_paid AS "amountPaid", e.refunded_amount AS "refundedAmount",
  e.full_refund_due AS "fullRefundDue", e.status, e.payment_method AS "paymentMethod", e.payment_date AS "paymentDate",
  e.counterparty, e.reference, e.note,
  e.created_at AS "createdAt", e.updated_at AS "updatedAt",
  COALESCE(
    (SELECT string_agg(bs.service_name, ' + ' ORDER BY bs.sort_order, bs.id)
       FROM booking_services bs WHERE bs.booking_id = e.booking_id),
    s.name) AS "serviceName",
  br.name AS "branchName", w.name AS "workerName",
  b.booking_code AS "bookingCode", b.status AS "bookingStatus",
  b.customer_name AS "bookingCustomer", b.customer_phone AS "bookingPhone",
  b.start_time::text AS "bookingTime"`;
const ENTRY_FROM = `
  FROM finance_entries e
  LEFT JOIN services s ON s.id = e.service_id
  LEFT JOIN branches br ON br.id = e.branch_id
  LEFT JOIN workers w ON w.id = e.worker_id
  LEFT JOIN bookings b ON b.id = e.booking_id`;

const cents = (value) => Math.round(Number(value || 0) * 100);
const money = (value) => cents(value) / 100;

function decorateEntry(row) {
  if (!row) return null;
  const amount = money(row.amount);
  const tipAmount = money(row.tipAmount);
  const amountPaid = money(row.amountPaid);
  const refundedAmount = money(row.refundedAmount);
  const receivedAmount = money(amountPaid - refundedAmount);
  const totalDue = money(amount + tipAmount);
  const balanceDue = ['void', 'refund_due', 'refunded'].includes(row.status)
    ? 0 : money(Math.max(totalDue - receivedAmount, 0));
  const refundDue = row.fullRefundDue
    ? money(Math.max(receivedAmount, 0))
    : money(Math.max(receivedAmount - totalDue, 0));
  return {
    ...row,
    id: idToString(row.id),
    bookingId: idToString(row.bookingId),
    serviceId: idToString(row.serviceId),
    branchId: idToString(row.branchId),
    workerId: idToString(row.workerId),
    recurringId: idToString(row.recurringId),
    entryDate: normalizeDate(row.entryDate),
    paymentDate: row.paymentDate ? normalizeDate(row.paymentDate) : null,
    amount, tipAmount, amountPaid, refundedAmount, receivedAmount,
    totalDue, balanceDue, refundDue,
    currency: 'ETB',
  };
}

function filterSql(filters = {}, alias = 'e', dateField = 'entry_date') {
  const conditions = [];
  const params = [];
  const add = (sql, value) => { params.push(value); conditions.push(`${sql} $${params.length}`); };
  if (filters.from) add(`${alias}.${dateField} >=`, filters.from);
  if (filters.to) add(`${alias}.${dateField} <=`, filters.to);
  if (filters.branchId) add(`${alias}.branch_id =`, filters.branchId);
  if (filters.workerId) add(`${alias}.worker_id =`, filters.workerId);
  if (filters.entryType) add(`${alias}.entry_type =`, filters.entryType);
  if (filters.category) {
    params.push(filters.category);
    conditions.push(`lower(${alias}.category) = lower($${params.length})`);
  }
  if (filters.status) add(`${alias}.status =`, filters.status);
  if (filters.source) add(`${alias}.source =`, filters.source);
  if (filters.paymentMethod && dateField === 'entry_date') {
    add(`${alias}.payment_method =`, filters.paymentMethod);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const p = `$${params.length}`;
    conditions.push(`(${alias}.category ILIKE ${p} OR ${alias}.counterparty ILIKE ${p}
      OR ${alias}.reference ILIKE ${p} OR ${alias}.note ILIKE ${p}
      OR COALESCE(s.name,'') ILIKE ${p}
      OR EXISTS (SELECT 1 FROM booking_services bs WHERE bs.booking_id = e.booking_id AND bs.service_name ILIKE ${p}) OR COALESCE(w.name,'') ILIKE ${p}
      OR COALESCE(br.name,'') ILIKE ${p} OR COALESCE(b.booking_code,'') ILIKE ${p}
      OR COALESCE(b.customer_name,'') ILIKE ${p})`);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

async function listEntries(filters = {}, db = { query }) {
  const { where, params } = filterSql(filters);
  const { rows } = await db.query(
    `SELECT ${ENTRY_COLUMNS} ${ENTRY_FROM} ${where}
      ORDER BY e.entry_date DESC, e.id DESC LIMIT 1000`, params,
  );
  return rows.map(decorateEntry);
}

async function getEntry(id, db = { query }, lock = false) {
  const { rows } = await db.query(
    `SELECT ${ENTRY_COLUMNS} ${ENTRY_FROM} WHERE e.id = $1 ${lock ? 'FOR UPDATE OF e' : ''}`,
    [id],
  );
  return decorateEntry(rows[0]);
}

async function getEntryByBooking(bookingId, db = { query }, lock = false) {
  const { rows } = await db.query(
    `SELECT ${ENTRY_COLUMNS} ${ENTRY_FROM} WHERE e.booking_id = $1 ${lock ? 'FOR UPDATE OF e' : ''}`,
    [bookingId],
  );
  return decorateEntry(rows[0]);
}

async function insertEntry(client, data) {
  const { rows } = await client.query(
    `INSERT INTO finance_entries (
       entry_type, source, booking_id, service_id, branch_id, worker_id,
       recurring_id, recurring_period, entry_date, category, amount, tip_amount,
       amount_paid, refunded_amount, full_refund_due, status, payment_method, payment_date,
       counterparty, reference, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
     RETURNING id`,
    [data.entryType, data.source || 'manual', data.bookingId || null,
      data.serviceId || null, data.branchId || null, data.workerId || null,
      data.recurringId || null, data.recurringPeriod || null, data.entryDate,
      data.category, data.amount, data.tipAmount || 0, data.amountPaid || 0,
      data.refundedAmount || 0, Boolean(data.fullRefundDue), data.status || 'expected',
      data.paymentMethod || null, data.paymentDate || null,
      data.counterparty || '', data.reference || '', data.note || ''],
  );
  return getEntry(rows[0].id, client);
}

async function updateEntry(client, id, data) {
  const map = {
    entryType: 'entry_type', source: 'source', bookingId: 'booking_id',
    serviceId: 'service_id', branchId: 'branch_id', workerId: 'worker_id',
    recurringId: 'recurring_id', recurringPeriod: 'recurring_period',
    entryDate: 'entry_date', category: 'category', amount: 'amount',
    tipAmount: 'tip_amount', amountPaid: 'amount_paid',
    refundedAmount: 'refunded_amount', fullRefundDue: 'full_refund_due', status: 'status',
    paymentMethod: 'payment_method', paymentDate: 'payment_date',
    counterparty: 'counterparty', reference: 'reference', note: 'note',
  };
  const entries = Object.entries(map).filter(([field]) => data[field] !== undefined);
  if (!entries.length) return getEntry(id, client);
  const sets = entries.map(([, column], i) => `${column} = $${i + 1}`);
  await client.query(
    `UPDATE finance_entries SET ${sets.join(', ')}, updated_at = now() WHERE id = $${entries.length + 1}`,
    [...entries.map(([field]) => data[field]), id],
  );
  return getEntry(id, client);
}

async function deleteEntry(client, id) {
  const { rowCount } = await client.query('DELETE FROM finance_entries WHERE id = $1', [id]);
  return rowCount > 0;
}

const PAYMENT_COLUMNS = `
  p.id, p.entry_id AS "entryId", p.kind, p.amount,
  p.payment_method AS "paymentMethod", p.payment_date AS "paymentDate",
  p.reference, p.note, p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;

function decoratePayment(row) {
  if (!row) return null;
  return {
    ...row, id: idToString(row.id), entryId: idToString(row.entryId),
    amount: money(row.amount), paymentDate: normalizeDate(row.paymentDate),
  };
}

async function listPayments(filters = {}, db = { query }) {
  // Payment-date range for received money; entry filters still apply.
  const conditions = [];
  const allParams = [];
  const rebuilt = filterSql({ ...filters, from: undefined, to: undefined, paymentMethod: undefined }, 'e', 'entry_date');
  if (rebuilt.where) {
    conditions.push(rebuilt.where.replace(/^WHERE /, ''));
    allParams.push(...rebuilt.params);
  }
  if (filters.from) { allParams.push(filters.from); conditions.push(`p.payment_date >= $${allParams.length}`); }
  if (filters.to) { allParams.push(filters.to); conditions.push(`p.payment_date <= $${allParams.length}`); }
  if (filters.paymentMethod) {
    allParams.push(filters.paymentMethod);
    conditions.push(`p.payment_method = $${allParams.length}`);
  }
  const sqlWhere = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT ${PAYMENT_COLUMNS}, e.entry_type AS "entryType", e.category,
            e.branch_id AS "branchId", e.worker_id AS "workerId",
            e.service_id AS "serviceId", e.booking_id AS "bookingId",
            COALESCE(
              (SELECT string_agg(bs.service_name, ' + ' ORDER BY bs.sort_order, bs.id)
                 FROM booking_services bs WHERE bs.booking_id = e.booking_id),
              s.name) AS "serviceName",
            br.name AS "branchName", w.name AS "workerName"
       FROM finance_payments p
       JOIN finance_entries e ON e.id = p.entry_id
       LEFT JOIN services s ON s.id = e.service_id
       LEFT JOIN branches br ON br.id = e.branch_id
       LEFT JOIN workers w ON w.id = e.worker_id
       LEFT JOIN bookings b ON b.id = e.booking_id
       ${sqlWhere}
      ORDER BY p.payment_date DESC, p.id DESC LIMIT 2000`,
    allParams,
  );
  return rows.map((row) => ({
    ...decoratePayment(row),
    branchId: idToString(row.branchId), workerId: idToString(row.workerId),
    serviceId: idToString(row.serviceId), bookingId: idToString(row.bookingId),
  }));
}

async function listPaymentsForEntry(entryId, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${PAYMENT_COLUMNS} FROM finance_payments p
      WHERE p.entry_id = $1 ORDER BY p.payment_date, p.id`, [entryId],
  );
  return rows.map(decoratePayment);
}

async function getPayment(id, db = { query }, lock = false) {
  const { rows } = await db.query(
    `SELECT ${PAYMENT_COLUMNS} FROM finance_payments p WHERE p.id = $1 ${lock ? 'FOR UPDATE' : ''}`,
    [id],
  );
  return decoratePayment(rows[0]);
}

async function insertPayment(client, data) {
  const { rows } = await client.query(
    `INSERT INTO finance_payments
       (entry_id, kind, amount, payment_method, payment_date, reference, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [data.entryId, data.kind || 'payment', data.amount,
      data.paymentMethod || 'Cash', data.paymentDate,
      data.reference || '', data.note || ''],
  );
  return getPayment(rows[0].id, client);
}

async function updatePayment(client, id, data) {
  const map = {
    kind: 'kind', amount: 'amount', paymentMethod: 'payment_method',
    paymentDate: 'payment_date', reference: 'reference', note: 'note',
  };
  const entries = Object.entries(map).filter(([field]) => data[field] !== undefined);
  if (entries.length) {
    const sets = entries.map(([, column], i) => `${column} = $${i + 1}`);
    await client.query(
      `UPDATE finance_payments SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${entries.length + 1}`,
      [...entries.map(([field]) => data[field]), id],
    );
  }
  return getPayment(id, client);
}

async function deletePayment(client, id) {
  const { rowCount } = await client.query('DELETE FROM finance_payments WHERE id = $1', [id]);
  return rowCount > 0;
}

const RECURRING_COLUMNS = `
  r.id, r.category, r.amount, r.branch_id AS "branchId", r.counterparty,
  r.payment_method AS "paymentMethod", r.reference, r.note,
  r.day_of_month AS "dayOfMonth", r.next_due_date AS "nextDueDate",
  r.last_paid_date AS "lastPaidDate", r.is_active AS "isActive",
  r.created_at AS "createdAt", r.updated_at AS "updatedAt",
  br.name AS "branchName"`;

function decorateRecurring(row) {
  if (!row) return null;
  return {
    ...row, id: idToString(row.id), branchId: idToString(row.branchId),
    amount: money(row.amount), nextDueDate: normalizeDate(row.nextDueDate),
    lastPaidDate: row.lastPaidDate ? normalizeDate(row.lastPaidDate) : null,
  };
}

async function listRecurring(db = { query }) {
  const { rows } = await db.query(
    `SELECT ${RECURRING_COLUMNS} FROM finance_recurring_expenses r
       LEFT JOIN branches br ON br.id = r.branch_id
      ORDER BY r.is_active DESC, r.next_due_date, r.id`,
  );
  return rows.map(decorateRecurring);
}

async function getRecurring(id, db = { query }, lock = false) {
  const { rows } = await db.query(
    `SELECT ${RECURRING_COLUMNS} FROM finance_recurring_expenses r
       LEFT JOIN branches br ON br.id = r.branch_id
      WHERE r.id = $1 ${lock ? 'FOR UPDATE OF r' : ''}`, [id],
  );
  return decorateRecurring(rows[0]);
}

async function insertRecurring(client, data) {
  const { rows } = await client.query(
    `INSERT INTO finance_recurring_expenses
       (category, amount, branch_id, counterparty, payment_method, reference,
        note, day_of_month, next_due_date, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [data.category, data.amount, data.branchId || null, data.counterparty || '',
      data.paymentMethod || 'Cash', data.reference || '', data.note || '',
      data.dayOfMonth, data.nextDueDate, data.isActive !== false],
  );
  return getRecurring(rows[0].id, client);
}

async function updateRecurring(client, id, data) {
  const map = {
    category: 'category', amount: 'amount', branchId: 'branch_id',
    counterparty: 'counterparty', paymentMethod: 'payment_method',
    reference: 'reference', note: 'note', dayOfMonth: 'day_of_month',
    nextDueDate: 'next_due_date', lastPaidDate: 'last_paid_date',
    isActive: 'is_active',
  };
  const entries = Object.entries(map).filter(([field]) => data[field] !== undefined);
  if (entries.length) {
    const sets = entries.map(([, column], i) => `${column} = $${i + 1}`);
    await client.query(
      `UPDATE finance_recurring_expenses SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${entries.length + 1}`,
      [...entries.map(([field]) => data[field]), id],
    );
  }
  return getRecurring(id, client);
}

async function deleteRecurring(client, id) {
  const { rowCount } = await client.query(
    'DELETE FROM finance_recurring_expenses WHERE id = $1', [id],
  );
  return rowCount > 0;
}

async function listBudgets(db = { query }) {
  const { rows } = await db.query(
    `SELECT b.id, b.category, b.branch_id AS "branchId",
            b.monthly_amount AS "monthlyAmount", br.name AS "branchName",
            b.created_at AS "createdAt", b.updated_at AS "updatedAt"
       FROM finance_budgets b
       LEFT JOIN branches br ON br.id = b.branch_id
      ORDER BY lower(b.category), b.id`,
  );
  return rows.map((row) => ({
    ...row, id: idToString(row.id), branchId: idToString(row.branchId),
    monthlyAmount: money(row.monthlyAmount),
  }));
}

async function upsertBudget(client, data) {
  const { rows } = await client.query(
    `INSERT INTO finance_budgets (category, branch_id, monthly_amount)
     VALUES ($1,$2,$3)
     ON CONFLICT (lower(category), COALESCE(branch_id, 0))
     DO UPDATE SET category = EXCLUDED.category,
                   monthly_amount = EXCLUDED.monthly_amount,
                   updated_at = now()
     RETURNING id`,
    [data.category, data.branchId || null, data.monthlyAmount],
  );
  const budgets = await listBudgets(client);
  return budgets.find((b) => b.id === String(rows[0].id));
}

async function deleteBudget(client, id) {
  const { rowCount } = await client.query('DELETE FROM finance_budgets WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  cents, money, decorateEntry, decoratePayment,
  listEntries, getEntry, getEntryByBooking, insertEntry, updateEntry, deleteEntry,
  listPayments, listPaymentsForEntry, getPayment, insertPayment,
  updatePayment, deletePayment,
  listRecurring, getRecurring, insertRecurring, updateRecurring, deleteRecurring,
  listBudgets, upsertBudget, deleteBudget,
};
