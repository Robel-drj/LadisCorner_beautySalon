'use strict';

process.env.NODE_ENV = 'test';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  statusFor, summarize, budgetProgress, nextMonthlyDate, csvEscape,
} = require('../src/modules/finance/finance.service');
const { decorateEntry } = require('../src/modules/finance/finance.repository');
const {
  createEntrySchema, paymentSchema, filtersSchema,
} = require('../src/modules/finance/finance.validation');

function entry(overrides = {}) {
  return decorateEntry({
    id: 1, entryType: 'income', source: 'booking', bookingId: 10,
    serviceId: 2, branchId: 3, workerId: 4, entryDate: '2026-12-10',
    category: 'Booking/package', amount: 1000, tipAmount: 0,
    amountPaid: 0, refundedAmount: 0, status: 'expected',
    paymentMethod: null, paymentDate: null, counterparty: 'Customer',
    reference: 'LUL-TEST', note: '', serviceName: 'Bridal package',
    branchName: 'Branch 1', workerName: 'Worker', bookingCode: 'LUL-TEST',
    bookingStatus: 'confirmed', ...overrides,
  });
}

test('finance status: unpaid, partial, paid, refunded and overpaid', () => {
  assert.equal(statusFor(entry()), 'expected');
  assert.equal(statusFor(entry({ amountPaid: 400 })), 'partial');
  assert.equal(statusFor(entry({ amountPaid: 1000 })), 'paid');
  assert.equal(statusFor(entry({ amountPaid: 1000, tipAmount: 100 })), 'partial');
  assert.equal(statusFor(entry({ amountPaid: 1100, tipAmount: 100 })), 'paid');
  assert.equal(statusFor(entry({ amountPaid: 500, refundedAmount: 500 })), 'refunded');
  assert.equal(statusFor(entry({ amountPaid: 1200 })), 'refund_due');
  assert.equal(statusFor(entry({ entryType: 'expense', amountPaid: 1000 })), 'paid');
});

test('entry decoration keeps exact balance and refund due', () => {
  const partial = entry({ amount: 999.99, amountPaid: 333.33, status: 'partial' });
  assert.equal(partial.receivedAmount, 333.33);
  assert.equal(partial.balanceDue, 666.66);
  const cancelledPaid = entry({
    amountPaid: 700, status: 'refund_due', bookingStatus: 'cancelled', fullRefundDue: true,
  });
  assert.equal(cancelledPaid.balanceDue, 0);
  assert.equal(cancelledPaid.refundDue, 700);
});

test('summary separates expected, received, outstanding, expenses and nets', () => {
  const entries = [
    entry({ id: 1, amount: 1000, amountPaid: 400, status: 'partial' }),
    entry({
      id: 2, source: 'manual', bookingId: null, category: 'Product sale',
      amount: 200, amountPaid: 200, status: 'paid', entryDate: '2026-12-11',
    }),
    entry({
      id: 3, entryType: 'expense', source: 'manual', bookingId: null,
      category: 'Rent', amount: 500, amountPaid: 500, status: 'paid',
      paymentMethod: 'Bank transfer', entryDate: '2026-12-11',
    }),
    entry({
      id: 4, amount: 900, status: 'void', bookingStatus: 'cancelled',
      entryDate: '2026-12-12',
    }),
  ];
  const payments = [
    {
      id: '1', entryId: '1', kind: 'payment', amount: 400,
      paymentMethod: 'Telebirr', paymentDate: '2026-12-10', entryType: 'income',
      serviceId: '2', serviceName: 'Bridal package', workerId: '4',
      workerName: 'Worker', branchId: '3',
    },
    {
      id: '2', entryId: '2', kind: 'payment', amount: 200,
      paymentMethod: 'Cash', paymentDate: '2026-12-11', entryType: 'income',
      branchId: '3',
    },
    {
      id: '3', entryId: '3', kind: 'payment', amount: 500,
      paymentMethod: 'Bank transfer', paymentDate: '2026-12-11',
      entryType: 'expense', branchId: '3',
    },
  ];
  const result = summarize(entries, payments, {
    from: '2026-12-01', to: '2026-12-31',
  });
  assert.equal(result.summary.expectedIncome, 1200);
  assert.equal(result.summary.receivedIncome, 600);
  assert.equal(result.summary.outstandingBalance, 600);
  assert.equal(result.summary.expenses, 500);
  assert.equal(result.summary.netProfit, 100);
  assert.equal(result.summary.projectedNet, 700);
  assert.equal(result.groupBy, 'day');
  assert.equal(result.services[0].label, 'Bridal package');
  assert.equal(result.services[0].received, 400);
  assert.equal(result.dailyClosing.find((r) => r.method === 'Telebirr').net, 400);
  assert.equal(result.dailyClosing.find((r) => r.method === 'Bank transfer').net, -500);
});

test('summary chart groups by week and month for longer ranges', () => {
  const entries = [entry({ entryDate: '2026-12-10' })];
  assert.equal(summarize(entries, [], {
    from: '2026-11-01', to: '2026-12-31',
  }).groupBy, 'week');
  const monthly = summarize(entries, [], {
    from: '2026-01-01', to: '2026-12-31',
  });
  assert.equal(monthly.groupBy, 'month');
  assert.equal(monthly.chart[0].label, '2026-12');
});

test('budget progress warns near and over limit', () => {
  const budgets = [
    { id: '1', category: 'Rent', branchId: null, monthlyAmount: 1000 },
    { id: '2', category: 'Utilities', branchId: null, monthlyAmount: 1000 },
  ];
  const entries = [
    entry({
      entryType: 'expense', category: 'Rent', amount: 850,
      amountPaid: 850, status: 'paid', entryDate: '2026-12-05',
    }),
    entry({
      entryType: 'expense', category: 'Utilities', amount: 1100,
      amountPaid: 1100, status: 'paid', entryDate: '2026-12-06',
    }),
  ];
  const progress = budgetProgress(budgets, entries, { to: '2026-12-31' });
  assert.equal(progress[0].warning, 'near');
  assert.equal(progress[0].remaining, 150);
  assert.equal(progress[1].warning, 'over');
  assert.equal(progress[1].remaining, -100);
});

test('recurring next date handles short months', () => {
  assert.equal(nextMonthlyDate('2026-01-31', 31), '2026-02-28');
  assert.equal(nextMonthlyDate('2026-12-15', 15), '2027-01-15');
  assert.equal(nextMonthlyDate('2024-01-31', 31), '2024-02-29');
});

test('finance validation rejects negative, over-precise and bad dates', () => {
  const base = {
    entryType: 'expense', entryDate: '2026-12-10', category: 'Rent', amount: 100,
  };
  assert.equal(createEntrySchema.safeParse(base).success, true);
  assert.equal(createEntrySchema.safeParse({ ...base, amount: -1 }).success, false);
  assert.equal(createEntrySchema.safeParse({ ...base, amount: 10.123 }).success, false);
  assert.equal(createEntrySchema.safeParse({ ...base, entryDate: '2026-02-30' }).success, false);
  assert.equal(paymentSchema.safeParse({
    amount: 100, paymentDate: '2026-12-10', paymentMethod: 'Telebirr',
  }).success, true);
  assert.equal(paymentSchema.safeParse({
    amount: 100, paymentDate: '2026-12-10', paymentMethod: 'Bitcoin',
  }).success, false);
  assert.equal(filtersSchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success, false);
});

test('migration 008 is idempotent, unique per booking and backfills safely', () => {
  const sql = fs.readFileSync(path.join(
    __dirname, '..', '..', 'database', 'migrations', '008_finance_tracker.sql',
  ), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS finance_entries/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS finance_entries_booking_unique/);
  assert.match(sql, /WHERE b\.status IN \('confirmed', 'finished'\)/);
  assert.doesNotMatch(sql, /b\.status IN \([^)]*'released'/);
  assert.match(sql, /ON CONFLICT \(booking_id\) WHERE booking_id IS NOT NULL DO NOTHING/);
  assert.match(sql, /'expected'/);
  assert.doesNotMatch(sql, /INSERT INTO finance_(payments|budgets|recurring_expenses)/);
});

test('CSV escaping protects commas and quotes', () => {
  assert.equal(csvEscape('Rent, December'), '"Rent, December"');
  assert.equal(csvEscape('Say "paid"'), '"Say ""paid"""');
});

test('owner finance routes require a JWT', async () => {
  const app = require('../src/app');
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/owner/finance`);
    assert.equal(response.status, 401);
    const create = await fetch(`http://127.0.0.1:${port}/api/owner/finance/entries`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entryType: 'expense', entryDate: '2026-12-10', category: 'Rent', amount: 100,
      }),
    });
    assert.equal(create.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
