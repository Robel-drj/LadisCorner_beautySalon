'use strict';

const { withTransaction } = require('../../config/db');
const { badRequest, conflict, notFound } = require('../../shared/errors');
const { todayInTimezone, SALON_TIMEZONE, normalizeDate } = require('../../shared/time');
const repository = require('./finance.repository');
const {
  PAYMENT_METHODS, INCOME_CATEGORIES, EXPENSE_CATEGORIES,
} = require('./finance.validation');

const { cents, money } = repository;
const ACTIVE_BOOKING_STATUSES = ['confirmed', 'finished'];
const KEPT_BOOKING_STATUSES = ['confirmed', 'finished', 'released'];

function statusFor(entry) {
  const total = cents(entry.amount) + cents(entry.tipAmount);
  const received = cents(entry.amountPaid) - cents(entry.refundedAmount);
  if (entry.entryType === 'expense') return 'paid';
  if (received > total) return 'refund_due';
  if (received <= 0) return entry.refundedAmount > 0 && entry.amountPaid > 0
    ? 'refunded' : 'expected';
  if (received < total) return 'partial';
  return 'paid';
}

async function refreshEntryTotals(client, entryId, forcedStatus) {
  const entry = await repository.getEntry(entryId, client, true);
  if (!entry) throw notFound('Finance entry not found.');
  const payments = await repository.listPaymentsForEntry(entryId, client);
  const paid = payments.filter((p) => p.kind === 'payment')
    .reduce((sum, p) => sum + cents(p.amount), 0);
  const refunded = payments.filter((p) => p.kind === 'refund')
    .reduce((sum, p) => sum + cents(p.amount), 0);
  const last = payments[payments.length - 1];
  const next = {
    ...entry,
    amountPaid: paid / 100,
    refundedAmount: refunded / 100,
    paymentMethod: last ? last.paymentMethod : entry.paymentMethod,
    paymentDate: last ? last.paymentDate : entry.paymentDate,
  };
  next.status = forcedStatus || statusFor(next);
  return repository.updateEntry(client, entryId, {
    amountPaid: next.amountPaid,
    refundedAmount: next.refundedAmount,
    paymentMethod: next.paymentMethod || null,
    paymentDate: next.paymentDate || null,
    status: next.status,
  });
}

async function assertReferences(client, { branchId, workerId, serviceId }) {
  const checks = [
    ['branches', branchId, 'Branch'],
    ['workers', workerId, 'Worker'],
    ['services', serviceId, 'Service'],
  ];
  for (const [table, id, label] of checks) {
    if (!id) continue;
    // Table names are internal constants, values are bound parameters.
    // eslint-disable-next-line no-await-in-loop
    const { rows } = await client.query(`SELECT id FROM ${table} WHERE id = $1`, [id]);
    if (!rows.length) throw badRequest(`${label} does not exist.`);
  }
}

function validatePaidAgainstTotal(entryType, amount, tipAmount, amountPaid) {
  if (cents(amountPaid) > cents(amount) + cents(tipAmount)) {
    throw badRequest(entryType === 'expense'
      ? 'Paid amount cannot be more than the expense amount.'
      : 'Paid amount cannot be more than the total plus tip.');
  }
}

async function createEntry(input) {
  return withTransaction(async (client) => {
    await assertReferences(client, input);
    const amountPaid = input.amountPaid === undefined
      ? input.amount + (input.tipAmount || 0) : input.amountPaid;
    validatePaidAgainstTotal(input.entryType, input.amount, input.tipAmount || 0, amountPaid);
    if (input.entryType === 'expense' && cents(amountPaid) !== cents(input.amount)) {
      throw badRequest('An expense is recorded when it is paid; paid amount must equal expense amount.');
    }
    const paymentDate = input.paymentDate || input.entryDate;
    const entry = await repository.insertEntry(client, {
      ...input,
      source: 'manual',
      amountPaid: 0,
      refundedAmount: 0,
      status: input.entryType === 'expense' ? 'paid' : 'expected',
      paymentMethod: amountPaid > 0 ? (input.paymentMethod || 'Cash') : null,
      paymentDate: amountPaid > 0 ? paymentDate : null,
    });
    if (cents(amountPaid) > 0) {
      await repository.insertPayment(client, {
        entryId: entry.id, kind: 'payment', amount: amountPaid,
        paymentMethod: input.paymentMethod || 'Cash', paymentDate,
        reference: input.reference || '', note: input.note || '',
      });
      return refreshEntryTotals(client, entry.id);
    }
    return entry;
  });
}

async function updateEntry(id, input) {
  return withTransaction(async (client) => {
    const current = await repository.getEntry(id, client, true);
    if (!current) throw notFound('Finance entry not found.');
    if (current.source === 'booking') {
      const allowed = ['note', 'reference', 'counterparty', 'tipAmount'];
      const changed = Object.keys(input).filter((key) => !allowed.includes(key)
        && String(input[key] ?? '') !== String(current[key] ?? ''));
      if (changed.length) {
        throw badRequest('Booking income amount, date, category, branch and worker come from the booking. Move/edit the booking, or record a payment/refund here.');
      }
      const nextTip = input.tipAmount === undefined ? current.tipAmount : input.tipAmount;
      if (cents(current.receivedAmount) > cents(current.amount) + cents(nextTip)
          && current.status !== 'refund_due') {
        throw badRequest('Tip cannot be reduced below money already received.');
      }
      const updated = await repository.updateEntry(client, id, {
        note: input.note === undefined ? current.note : input.note,
        reference: input.reference === undefined ? current.reference : input.reference,
        counterparty: input.counterparty === undefined ? current.counterparty : input.counterparty,
        tipAmount: nextTip,
      });
      return refreshEntryTotals(client, updated.id,
        ['void', 'refund_due'].includes(current.status) ? current.status : undefined);
    }

    const next = { ...current, ...input };
    await assertReferences(client, next);
    const payments = await repository.listPaymentsForEntry(id, client);
    const received = cents(current.amountPaid) - cents(current.refundedAmount);
    if (next.entryType === 'expense') {
      if (received > 0 && cents(next.amount) !== received) {
        throw badRequest('Edit or delete the expense payment first if the expense amount changes.');
      }
      next.tipAmount = 0;
    }
    validatePaidAgainstTotal(next.entryType, next.amount, next.tipAmount || 0,
      Math.max(received, 0));
    const updated = await repository.updateEntry(client, id, {
      entryType: next.entryType, entryDate: next.entryDate, category: next.category,
      amount: next.amount, tipAmount: next.tipAmount || 0,
      branchId: next.branchId || null, workerId: next.workerId || null,
      serviceId: next.serviceId || null, counterparty: next.counterparty || '',
      reference: next.reference || '', note: next.note || '',
    });
    // Manual amountPaid in an edit adjusts the payment ledger only when
    // there is a simple/no payment history; otherwise payments are edited
    // individually so the audit trail stays clear.
    if (input.amountPaid !== undefined && cents(input.amountPaid) !== received) {
      if (payments.length > 1 || current.refundedAmount > 0) {
        throw badRequest('This entry has payment history. Edit payments individually instead of changing paid amount here.');
      }
      validatePaidAgainstTotal(next.entryType, next.amount, next.tipAmount || 0, input.amountPaid);
      if (payments.length === 1 && cents(input.amountPaid) > 0) {
        await repository.updatePayment(client, payments[0].id, {
          amount: input.amountPaid,
          paymentMethod: input.paymentMethod || payments[0].paymentMethod,
          paymentDate: input.paymentDate || payments[0].paymentDate,
        });
      } else if (payments.length === 1) {
        await repository.deletePayment(client, payments[0].id);
      } else if (cents(input.amountPaid) > 0) {
        await repository.insertPayment(client, {
          entryId: id, kind: 'payment', amount: input.amountPaid,
          paymentMethod: input.paymentMethod || 'Cash',
          paymentDate: input.paymentDate || next.entryDate,
          reference: next.reference || '', note: next.note || '',
        });
      }
    }
    return refreshEntryTotals(client, updated.id);
  });
}

async function deleteEntry(id) {
  return withTransaction(async (client) => {
    const entry = await repository.getEntry(id, client, true);
    if (!entry) throw notFound('Finance entry not found.');
    if (entry.source === 'booking') {
      throw badRequest('Booking income cannot be deleted. Cancel/no-show the booking, or record a refund if money was paid.');
    }
    await repository.deleteEntry(client, id);
    return { ok: true, id: String(id) };
  });
}

async function recordPayment(entryId, input) {
  return withTransaction(async (client) => {
    const entry = await repository.getEntry(entryId, client, true);
    if (!entry) throw notFound('Finance entry not found.');
    if (entry.status === 'void') throw badRequest('This income is void. Confirm the booking again before recording payment.');
    const tipAmount = cents(entry.tipAmount) + cents(input.tipAmount || 0);
    const received = cents(entry.amountPaid) - cents(entry.refundedAmount);
    if (input.kind === 'refund') {
      if (cents(input.amount) > received) {
        throw badRequest('Refund cannot be more than money received and not yet refunded.');
      }
    } else if (received + cents(input.amount) > cents(entry.amount) + tipAmount) {
      throw badRequest('Payment is more than the balance due plus tip. Reduce it or add the extra as tip.');
    }
    if (tipAmount !== cents(entry.tipAmount)) {
      await repository.updateEntry(client, entryId, { tipAmount: tipAmount / 100 });
    }
    const payment = await repository.insertPayment(client, {
      entryId, kind: input.kind || 'payment', amount: input.amount,
      paymentMethod: input.paymentMethod || 'Cash', paymentDate: input.paymentDate,
      reference: input.reference || '', note: input.note || '',
    });
    const updated = await refreshEntryTotals(client, entryId);
    return { payment, entry: updated };
  });
}

async function updatePayment(paymentId, input) {
  return withTransaction(async (client) => {
    const payment = await repository.getPayment(paymentId, client, true);
    if (!payment) throw notFound('Payment not found.');
    const entry = await repository.getEntry(payment.entryId, client, true);
    const next = { ...payment, ...input };
    const payments = await repository.listPaymentsForEntry(entry.id, client);
    const others = payments.filter((p) => p.id !== payment.id);
    const paid = others.filter((p) => p.kind === 'payment')
      .reduce((s, p) => s + cents(p.amount), 0)
      + (next.kind === 'payment' ? cents(next.amount) : 0);
    const refunded = others.filter((p) => p.kind === 'refund')
      .reduce((s, p) => s + cents(p.amount), 0)
      + (next.kind === 'refund' ? cents(next.amount) : 0);
    if (refunded > paid) throw badRequest('Refunds cannot be more than payments received.');
    if (paid - refunded > cents(entry.amount) + cents(entry.tipAmount)
        && entry.status !== 'refund_due') {
      throw badRequest('Received money cannot be more than total plus tip.');
    }
    await repository.updatePayment(client, paymentId, {
      kind: next.kind, amount: next.amount, paymentMethod: next.paymentMethod,
      paymentDate: next.paymentDate, reference: next.reference || '', note: next.note || '',
    });
    const updated = await refreshEntryTotals(client, entry.id,
      ['void', 'refund_due'].includes(entry.status) ? entry.status : undefined);
    return { payment: await repository.getPayment(paymentId, client), entry: updated };
  });
}

async function deletePayment(paymentId) {
  return withTransaction(async (client) => {
    const payment = await repository.getPayment(paymentId, client, true);
    if (!payment) throw notFound('Payment not found.');
    const entry = await repository.getEntry(payment.entryId, client, true);
    const payments = await repository.listPaymentsForEntry(entry.id, client);
    const remaining = payments.filter((p) => p.id !== payment.id);
    const paid = remaining.filter((p) => p.kind === 'payment')
      .reduce((s, p) => s + cents(p.amount), 0);
    const refunded = remaining.filter((p) => p.kind === 'refund')
      .reduce((s, p) => s + cents(p.amount), 0);
    if (refunded > paid) {
      throw badRequest('Delete or edit the refund first; refunds cannot exceed payments.');
    }
    await repository.deletePayment(client, paymentId);
    const updated = await refreshEntryTotals(client, entry.id,
      ['void', 'refund_due'].includes(entry.status) ? entry.status : undefined);
    return { ok: true, id: String(paymentId), entry: updated };
  });
}

/**
 * Keep exactly one finance entry in step with a booking, inside the
 * caller's transaction. Booking is the bookings.repository shape.
 */
async function syncBookingFinance(client, booking) {
  if (!booking) return null;
  const existing = await repository.getEntryByBooking(booking.id, client, true);
  const amount = money(booking.totalPrice || 0);

  if (booking.status === 'pending') {
    if (!existing) return null;
    const received = cents(existing.amountPaid) - cents(existing.refundedAmount);
    await repository.updateEntry(client, existing.id, { fullRefundDue: received > 0 });
    return refreshEntryTotals(client, existing.id, received > 0 ? 'refund_due' : 'void');
  }

  if (['cancelled', 'no-show'].includes(booking.status)) {
    if (!existing) return null;
    const received = cents(existing.amountPaid) - cents(existing.refundedAmount);
    const updated = await repository.updateEntry(client, existing.id, {
      entryDate: booking.date, branchId: booking.branchId || null,
      workerId: booking.workerId || null, serviceId: booking.serviceId || null,
      counterparty: booking.customerName || existing.counterparty,
      reference: booking.code || existing.reference,
      fullRefundDue: received > 0,
    });
    return refreshEntryTotals(client, updated.id, received > 0 ? 'refund_due' : 'void');
  }

  if (!KEPT_BOOKING_STATUSES.includes(booking.status)) return existing;
  if (booking.status === 'released' && !existing) {
    // A release from pending must not invent income. Only a booking that
    // already had confirmed/finished income keeps it after release.
    return null;
  }
  if (cents(amount) <= 0) {
    if (!existing) return null;
    const received = cents(existing.amountPaid) - cents(existing.refundedAmount);
    return refreshEntryTotals(client, existing.id, received > 0 ? 'refund_due' : 'void');
  }

  let serviceName = booking.serviceNames || booking.serviceName;
  if (!serviceName && booking.id) {
    const { rows } = await client.query(
      `SELECT string_agg(service_name, ' + ' ORDER BY sort_order, id) AS name
         FROM booking_services WHERE booking_id = $1`,
      [booking.id],
    );
    serviceName = rows[0]?.name;
  }
  if (!serviceName && booking.serviceId) {
    const { rows } = await client.query(
      'SELECT name FROM services WHERE id = $1', [booking.serviceId],
    );
    serviceName = rows[0]?.name;
  }
  const category = booking.walkIn || booking.source === 'walk_in'
    ? 'Walk-in' : 'Booking/package';
  const note = `Automatic income from confirmed booking: ${serviceName || 'service/package'}`;
  if (!existing) {
    return repository.insertEntry(client, {
      entryType: 'income', source: 'booking', bookingId: booking.id,
      serviceId: booking.serviceId || null, branchId: booking.branchId || null,
      workerId: booking.workerId || null, entryDate: booking.date,
      category, amount, status: 'expected',
      counterparty: booking.customerName || '', reference: booking.code || '', note,
    });
  }
  const received = cents(existing.amountPaid) - cents(existing.refundedAmount);
  const updated = await repository.updateEntry(client, existing.id, {
    serviceId: booking.serviceId || null, branchId: booking.branchId || null,
    workerId: booking.workerId || null, entryDate: booking.date,
    category, amount, counterparty: booking.customerName || '',
    reference: booking.code || '', note, fullRefundDue: false,
  });
  const forced = received > cents(amount) + cents(existing.tipAmount)
    ? 'refund_due'
    : received <= 0 && cents(existing.refundedAmount) > 0 ? 'expected' : undefined;
  return refreshEntryTotals(client, updated.id, forced);
}

async function handleBookingDeleted(client, booking) {
  const existing = await repository.getEntryByBooking(booking.id, client, true);
  if (!existing) return null;
  const received = cents(existing.amountPaid) - cents(existing.refundedAmount);
  await repository.updateEntry(client, existing.id, {
    bookingId: null, fullRefundDue: received > 0,
    note: `${existing.note} Booking ${booking.code || booking.id} was deleted by owner.`.trim(),
  });
  return refreshEntryTotals(client, existing.id, received > 0 ? 'refund_due' : 'void');
}

async function recordBookingPayment(bookingId, input) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT b.id, b.booking_code AS code, b.service_id AS "serviceId",
              b.worker_id AS "workerId", b.branch_id AS "branchId",
              b.booking_date AS date, b.customer_name AS "customerName",
              b.status, b.source, b.is_walk_in AS "walkIn",
              b.total_price AS "totalPrice",
              COALESCE(
                (SELECT string_agg(bs.service_name, ' + ' ORDER BY bs.sort_order, bs.id)
                   FROM booking_services bs WHERE bs.booking_id = b.id),
                s.name) AS "serviceName"
         FROM bookings b JOIN services s ON s.id = b.service_id
        WHERE b.id = $1 FOR UPDATE OF b`, [bookingId],
    );
    if (!rows.length) throw notFound('Booking not found.');
    const booking = { ...rows[0], date: normalizeDate(rows[0].date) };
    if (!ACTIVE_BOOKING_STATUSES.includes(booking.status)
        && !(booking.status === 'released'
          && await repository.getEntryByBooking(bookingId, client))) {
      throw badRequest('Confirm the booking first. Pending, cancelled and no-show bookings do not create income.');
    }
    const entry = await syncBookingFinance(client, booking);
    if (!entry) throw badRequest('This booking has no price, so there is no income to pay.');
    // Reuse payment validation in this same transaction by inlining the
    // checks/insert (recordPayment opens its own transaction).
    const tipAmount = cents(entry.tipAmount) + cents(input.tipAmount || 0);
    const received = cents(entry.amountPaid) - cents(entry.refundedAmount);
    if ((input.kind || 'payment') === 'refund') {
      if (cents(input.amount) > received) {
        throw badRequest('Refund cannot be more than money received and not yet refunded.');
      }
    } else if (received + cents(input.amount) > cents(entry.amount) + tipAmount) {
      throw badRequest('Payment is more than the balance due plus tip.');
    }
    if (tipAmount !== cents(entry.tipAmount)) {
      await repository.updateEntry(client, entry.id, { tipAmount: tipAmount / 100 });
    }
    const payment = await repository.insertPayment(client, {
      entryId: entry.id, kind: input.kind || 'payment', amount: input.amount,
      paymentMethod: input.paymentMethod || 'Cash', paymentDate: input.paymentDate,
      reference: input.reference || booking.code || '', note: input.note || '',
    });
    return { payment, entry: await refreshEntryTotals(client, entry.id) };
  });
}

function bucketKey(date, groupBy) {
  if (groupBy === 'month') return date.slice(0, 7);
  if (groupBy === 'week') {
    const d = new Date(`${date}T00:00:00Z`);
    const day = (d.getUTCDay() + 6) % 7; // Monday start
    d.setUTCDate(d.getUTCDate() - day);
    return d.toISOString().slice(0, 10);
  }
  return date;
}

function chooseGroupBy(filters) {
  if (filters.groupBy) return filters.groupBy;
  if (!filters.from || !filters.to) return 'month';
  const days = (Date.parse(filters.to) - Date.parse(filters.from)) / 86400000 + 1;
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}

function summarize(entries, payments, filters = {}) {
  const income = entries.filter((e) => e.entryType === 'income'
    && !['void', 'refund_due', 'refunded'].includes(e.status));
  const expenses = entries.filter((e) => e.entryType === 'expense'
    && e.status !== 'void');
  const expectedCents = income.reduce((s, e) => s + cents(e.totalDue), 0);
  const outstandingCents = income.reduce((s, e) => s + cents(e.balanceDue), 0);
  const expenseCents = expenses.reduce((s, e) => s + cents(e.amount), 0);
  const receivedCents = payments
    .filter((p) => p.entryType === 'income')
    .reduce((s, p) => s + (p.kind === 'refund' ? -cents(p.amount) : cents(p.amount)), 0);
  const refundDueCents = entries.reduce((s, e) => s + cents(e.refundDue), 0);

  const groupBy = chooseGroupBy(filters);
  const buckets = new Map();
  const bucket = (key) => {
    if (!buckets.has(key)) buckets.set(key, { label: key, expectedIncome: 0, receivedIncome: 0, expenses: 0 });
    return buckets.get(key);
  };
  for (const e of income) bucket(bucketKey(e.entryDate, groupBy)).expectedIncome += cents(e.totalDue);
  for (const e of expenses) bucket(bucketKey(e.entryDate, groupBy)).expenses += cents(e.amount);
  for (const p of payments.filter((x) => x.entryType === 'income')) {
    bucket(bucketKey(p.paymentDate, groupBy)).receivedIncome
      += p.kind === 'refund' ? -cents(p.amount) : cents(p.amount);
  }
  const chart = [...buckets.values()].sort((a, b) => a.label.localeCompare(b.label))
    .map((b) => ({
      label: b.label,
      expectedIncome: b.expectedIncome / 100,
      receivedIncome: b.receivedIncome / 100,
      expenses: b.expenses / 100,
      net: (b.receivedIncome - b.expenses) / 100,
    }));

  const breakdown = (rows, keyFn, labelFn) => {
    const map = new Map();
    for (const row of rows) {
      const key = keyFn(row);
      if (!map.has(key)) map.set(key, { key, label: labelFn(row), expected: 0, received: 0, outstanding: 0, expenses: 0, count: 0 });
      const item = map.get(key);
      item.count += 1;
      if (row.entryType === 'income') {
        item.expected += cents(row.totalDue);
        item.outstanding += cents(row.balanceDue);
      } else {
        item.expenses += cents(row.amount);
      }
    }
    return [...map.values()].map((x) => ({
      ...x, expected: x.expected / 100, received: x.received / 100,
      outstanding: x.outstanding / 100, expenses: x.expenses / 100,
    })).sort((a, b) => (b.expected + b.expenses) - (a.expected + a.expenses));
  };

  const categories = breakdown(entries.filter((e) => e.status !== 'void'),
    (e) => `${e.entryType}:${e.category.toLowerCase()}`,
    (e) => `${e.entryType === 'income' ? 'Income' : 'Expense'} · ${e.category}`);
  const services = breakdown(income.filter((e) => e.serviceId || e.serviceName),
    (e) => String(e.serviceName || e.serviceId), (e) => e.serviceName || 'Service/package');
  const workers = breakdown(income.filter((e) => e.workerId || e.workerName),
    (e) => String(e.workerId || e.workerName), (e) => e.workerName || 'Worker');
  const branches = breakdown(entries.filter((e) => e.status !== 'void'),
    (e) => String(e.branchId || 'none'), (e) => e.branchName || 'No branch');

  // Received by service/worker/branch from payment-date ledger.
  const addReceived = (list, keyFn) => {
    const byKey = new Map(list.map((x) => [x.key, x]));
    for (const p of payments.filter((x) => x.entryType === 'income')) {
      const item = byKey.get(keyFn(p));
      if (item) item.received = money(item.received
        + (p.kind === 'refund' ? -p.amount : p.amount));
    }
  };
  addReceived(services, (p) => String(p.serviceName || p.serviceId));
  addReceived(workers, (p) => String(p.workerId || p.workerName));
  addReceived(branches, (p) => String(p.branchId || 'none'));

  const closingMap = new Map(PAYMENT_METHODS.map((method) => [method, {
    method, incomeReceived: 0, refunds: 0, expensesPaid: 0, net: 0,
  }]));
  for (const p of payments) {
    const row = closingMap.get(p.paymentMethod) || closingMap.get('Other');
    if (p.entryType === 'income' && p.kind === 'payment') row.incomeReceived += cents(p.amount);
    if (p.entryType === 'income' && p.kind === 'refund') row.refunds += cents(p.amount);
  }
  for (const p of payments) {
    const row = closingMap.get(p.paymentMethod) || closingMap.get('Other');
    if (p.entryType === 'expense' && p.kind === 'payment') row.expensesPaid += cents(p.amount);
    if (p.entryType === 'expense' && p.kind === 'refund') row.expensesPaid -= cents(p.amount);
  }
  const dailyClosing = [...closingMap.values()].map((row) => ({
    method: row.method,
    incomeReceived: row.incomeReceived / 100,
    refunds: row.refunds / 100,
    expensesPaid: row.expensesPaid / 100,
    net: (row.incomeReceived - row.refunds - row.expensesPaid) / 100,
  }));

  return {
    summary: {
      expectedIncome: expectedCents / 100,
      receivedIncome: receivedCents / 100,
      outstandingBalance: outstandingCents / 100,
      refundDue: refundDueCents / 100,
      expenses: expenseCents / 100,
      netProfit: (receivedCents - expenseCents) / 100,
      projectedNet: (expectedCents - expenseCents) / 100,
      incomeCount: income.length,
      expenseCount: expenses.length,
    },
    groupBy, chart, categories, services, workers, branches, dailyClosing,
  };
}

function budgetProgress(budgets, entries, filters = {}) {
  const month = (filters.to || filters.from || todayInTimezone(SALON_TIMEZONE)).slice(0, 7);
  return budgets.map((budget) => {
    const spentCents = entries
      .filter((e) => e.entryType === 'expense' && e.status !== 'void'
        && e.entryDate.startsWith(month)
        && e.category.toLowerCase() === budget.category.toLowerCase()
        && (!budget.branchId || e.branchId === budget.branchId))
      .reduce((s, e) => s + cents(e.amount), 0);
    const budgetCents = cents(budget.monthlyAmount);
    return {
      ...budget, month, spent: spentCents / 100,
      remaining: (budgetCents - spentCents) / 100,
      percent: budgetCents ? Math.round((spentCents / budgetCents) * 1000) / 10 : 0,
      warning: spentCents >= budgetCents ? 'over'
        : spentCents >= budgetCents * 0.8 ? 'near' : 'ok',
    };
  });
}

async function overview(filters = {}) {
  const [entries, payments, recurring, budgets] = await Promise.all([
    repository.listEntries(filters),
    repository.listPayments(filters),
    repository.listRecurring(),
    repository.listBudgets(),
  ]);
  // Budget progress needs the budget month even when the entry filter is
  // a single day, so fetch that month's expenses separately when needed.
  const month = (filters.to || filters.from || todayInTimezone(SALON_TIMEZONE)).slice(0, 7);
  const monthEntries = await repository.listEntries({
    from: `${month}-01`, to: `${month}-31`, entryType: 'expense',
    branchId: filters.branchId,
  });
  const entryIds = new Set(entries.map((e) => e.id));
  return {
    filters,
    ...summarize(entries, payments, filters),
    entries,
    payments: payments.filter((p) => entryIds.has(p.entryId)
      || (filters.from && p.paymentDate >= filters.from
        && (!filters.to || p.paymentDate <= filters.to))),
    bookingPayments: entries.filter((e) => e.source === 'booking'),
    recurring: recurring.map((r) => ({
      ...r,
      due: r.isActive && r.nextDueDate <= todayInTimezone(SALON_TIMEZONE),
      overdue: r.isActive && r.nextDueDate < todayInTimezone(SALON_TIMEZONE),
    })),
    budgets: budgetProgress(budgets, monthEntries, filters),
    categoryOptions: { income: INCOME_CATEGORIES, expense: EXPENSE_CATEGORIES },
    paymentMethods: PAYMENT_METHODS,
  };
}

async function createRecurring(input) {
  return withTransaction(async (client) => {
    await assertReferences(client, input);
    return repository.insertRecurring(client, input);
  });
}

async function updateRecurring(id, input) {
  return withTransaction(async (client) => {
    const current = await repository.getRecurring(id, client, true);
    if (!current) throw notFound('Recurring expense not found.');
    await assertReferences(client, { ...current, ...input });
    return repository.updateRecurring(client, id, input);
  });
}

async function deleteRecurring(id) {
  return withTransaction(async (client) => {
    if (!(await repository.deleteRecurring(client, id))) {
      throw notFound('Recurring expense not found.');
    }
    return { ok: true, id: String(id) };
  });
}

function nextMonthlyDate(date, dayOfMonth) {
  const [y, m] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m, 1)); // first of next month
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0))
    .getUTCDate();
  next.setUTCDate(Math.min(dayOfMonth, lastDay));
  return next.toISOString().slice(0, 10);
}

async function markRecurringPaid(id, input) {
  return withTransaction(async (client) => {
    const recurring = await repository.getRecurring(id, client, true);
    if (!recurring) throw notFound('Recurring expense not found.');
    if (!recurring.isActive) throw badRequest('This recurring expense is paused. Resume it before marking paid.');
    const period = recurring.nextDueDate.slice(0, 7);
    const amount = input.amount || recurring.amount;
    const paymentMethod = input.paymentMethod || recurring.paymentMethod;
    let entry;
    try {
      entry = await repository.insertEntry(client, {
        entryType: 'expense', source: 'recurring', recurringId: recurring.id,
        recurringPeriod: period, branchId: recurring.branchId,
        entryDate: input.paymentDate, category: recurring.category, amount,
        status: 'paid', paymentMethod, paymentDate: input.paymentDate,
        counterparty: recurring.counterparty,
        reference: input.reference || recurring.reference,
        note: input.note || recurring.note,
      });
    } catch (err) {
      if (err.code === '23505') {
        throw conflict(`This recurring expense was already marked paid for ${period}.`);
      }
      throw err;
    }
    await repository.insertPayment(client, {
      entryId: entry.id, kind: 'payment', amount, paymentMethod,
      paymentDate: input.paymentDate,
      reference: input.reference || recurring.reference,
      note: input.note || recurring.note,
    });
    const paidEntry = await refreshEntryTotals(client, entry.id);
    const updatedRecurring = await repository.updateRecurring(client, id, {
      lastPaidDate: input.paymentDate,
      nextDueDate: nextMonthlyDate(recurring.nextDueDate, recurring.dayOfMonth),
    });
    return { entry: paidEntry, recurring: updatedRecurring };
  });
}

async function saveBudget(input) {
  return withTransaction(async (client) => {
    await assertReferences(client, input);
    return repository.upsertBudget(client, input);
  });
}

async function deleteBudget(id) {
  return withTransaction(async (client) => {
    if (!(await repository.deleteBudget(client, id))) throw notFound('Budget not found.');
    return { ok: true, id: String(id) };
  });
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function exportCsv(filters = {}) {
  const entries = await repository.listEntries(filters);
  const header = ['Date', 'Type', 'Source', 'Category', 'Service/package', 'Branch',
    'Worker', 'Customer/vendor', 'Booking code', 'Amount ETB', 'Tip ETB',
    'Received ETB', 'Balance due ETB', 'Refunded ETB', 'Status',
    'Payment method', 'Payment date', 'Reference/receipt', 'Note'];
  const lines = entries.map((e) => [
    e.entryDate, e.entryType, e.source, e.category, e.serviceName || '',
    e.branchName || '', e.workerName || '', e.counterparty, e.bookingCode || '',
    e.amount.toFixed(2), e.tipAmount.toFixed(2), e.receivedAmount.toFixed(2),
    e.balanceDue.toFixed(2), e.refundedAmount.toFixed(2), e.status,
    e.paymentMethod || '', e.paymentDate || '', e.reference, e.note,
  ].map(csvEscape).join(','));
  return [header.join(','), ...lines].join('\n');
}

module.exports = {
  statusFor, summarize, budgetProgress, nextMonthlyDate, csvEscape,
  overview, createEntry, updateEntry, deleteEntry,
  recordPayment, updatePayment, deletePayment, recordBookingPayment,
  syncBookingFinance, handleBookingDeleted,
  createRecurring, updateRecurring, deleteRecurring, markRecurringPaid,
  saveBudget, deleteBudget, exportCsv,
};
