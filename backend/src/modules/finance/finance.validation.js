'use strict';

const { z, dateString } = require('../../shared/validation');

const PAYMENT_METHODS = ['Cash', 'Telebirr', 'Bank transfer', 'Card', 'Other'];
const INCOME_CATEGORIES = ['Booking/package', 'Walk-in', 'Product sale', 'Deposit', 'Other'];
const EXPENSE_CATEGORIES = ['Rent', 'Salary', 'Products/supplies', 'Utilities', 'Transport',
  'Marketing', 'Maintenance', 'Tax/fee', 'Other'];

const money = z.coerce.number().finite().positive().max(999999999)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.000001,
    'Amount can have at most 2 decimal places.');
const moneyOrZero = z.coerce.number().finite().min(0).max(999999999)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.000001,
    'Amount can have at most 2 decimal places.');
const optionalId = z.union([z.coerce.number().int().positive(), z.literal(''), z.null()])
  .optional().transform((v) => (v === '' || v === null || v === undefined ? null : v));
const text = (max = 300) => z.string().trim().max(max).optional().default('');

const entryBody = {
  entryType: z.enum(['income', 'expense']),
  entryDate: dateString,
  category: z.string().trim().min(1).max(80),
  amount: money,
  tipAmount: moneyOrZero.optional().default(0),
  amountPaid: moneyOrZero.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
  paymentDate: dateString.optional().nullable(),
  branchId: optionalId,
  workerId: optionalId,
  serviceId: optionalId,
  counterparty: text(160),
  reference: text(120),
  note: text(1000),
};

const createEntrySchema = z.object(entryBody).strict();
const updateEntrySchema = z.object({
  ...entryBody,
  entryType: z.enum(['income', 'expense']).optional(),
  entryDate: dateString.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  amount: money.optional(),
}).strict();

const paymentSchema = z.object({
  kind: z.enum(['payment', 'refund']).optional().default('payment'),
  amount: money,
  tipAmount: moneyOrZero.optional().default(0),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('Cash'),
  paymentDate: dateString,
  reference: text(120),
  note: text(1000),
}).strict();
const updatePaymentSchema = paymentSchema.partial().extend({
  amount: money.optional(),
  paymentDate: dateString.optional(),
}).strict();

const recurringSchema = z.object({
  category: z.string().trim().min(1).max(80),
  amount: money,
  branchId: optionalId,
  counterparty: text(160),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('Cash'),
  reference: text(120),
  note: text(1000),
  dayOfMonth: z.coerce.number().int().min(1).max(31),
  nextDueDate: dateString,
  isActive: z.boolean().optional().default(true),
}).strict();
const updateRecurringSchema = recurringSchema.partial().strict();
const markRecurringPaidSchema = z.object({
  amount: money.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  paymentDate: dateString,
  reference: text(120),
  note: text(1000),
}).strict();

const budgetSchema = z.object({
  category: z.string().trim().min(1).max(80),
  branchId: optionalId,
  monthlyAmount: money,
}).strict();

const filtersSchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  branchId: optionalId,
  workerId: optionalId,
  entryType: z.enum(['income', 'expense']).optional(),
  category: z.string().trim().max(80).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  status: z.enum(['expected', 'partial', 'paid', 'void', 'refund_due', 'refunded']).optional(),
  source: z.enum(['manual', 'booking', 'recurring']).optional(),
  q: z.string().trim().max(120).optional(),
  groupBy: z.enum(['day', 'week', 'month']).optional(),
}).strict().refine((v) => !v.from || !v.to || v.from <= v.to,
  { message: 'From date must be before to date.', path: ['from'] });

module.exports = {
  PAYMENT_METHODS, INCOME_CATEGORIES, EXPENSE_CATEGORIES,
  createEntrySchema, updateEntrySchema, paymentSchema, updatePaymentSchema,
  recurringSchema, updateRecurringSchema, markRecurringPaidSchema,
  budgetSchema, filtersSchema,
};
