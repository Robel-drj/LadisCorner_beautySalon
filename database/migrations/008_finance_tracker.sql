-- Owner-only income & expense tracker.
-- No seed/demo finance rows are inserted. Existing confirmed/finished
-- bookings are backfilled once as expected (unpaid) income. Released
-- bookings are intentionally not backfilled: the old schema cannot prove
-- whether a released booking had first been confirmed/finished.

CREATE TABLE IF NOT EXISTS finance_recurring_expenses (
  id             BIGSERIAL PRIMARY KEY,
  category       TEXT NOT NULL,
  amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  branch_id      BIGINT REFERENCES branches(id) ON DELETE SET NULL,
  counterparty   TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'Cash'
                 CHECK (payment_method IN ('Cash','Telebirr','Bank transfer','Card','Other')),
  reference      TEXT NOT NULL DEFAULT '',
  note           TEXT NOT NULL DEFAULT '',
  day_of_month   INTEGER NOT NULL DEFAULT 1 CHECK (day_of_month BETWEEN 1 AND 31),
  next_due_date  DATE NOT NULL,
  last_paid_date DATE,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id             BIGSERIAL PRIMARY KEY,
  entry_type     TEXT NOT NULL CHECK (entry_type IN ('income','expense')),
  source         TEXT NOT NULL DEFAULT 'manual'
                 CHECK (source IN ('manual','booking','recurring')),
  booking_id     BIGINT REFERENCES bookings(id) ON DELETE SET NULL,
  service_id     BIGINT REFERENCES services(id) ON DELETE SET NULL,
  branch_id      BIGINT REFERENCES branches(id) ON DELETE SET NULL,
  worker_id      BIGINT REFERENCES workers(id) ON DELETE SET NULL,
  recurring_id   BIGINT REFERENCES finance_recurring_expenses(id) ON DELETE SET NULL,
  recurring_period TEXT,
  entry_date     DATE NOT NULL,
  category       TEXT NOT NULL,
  amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  tip_amount     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tip_amount >= 0),
  amount_paid    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  refunded_amount NUMERIC(14,2) NOT NULL DEFAULT 0
                 CHECK (refunded_amount >= 0 AND refunded_amount <= amount_paid),
  full_refund_due BOOLEAN NOT NULL DEFAULT false,
  status         TEXT NOT NULL DEFAULT 'expected'
                 CHECK (status IN ('expected','partial','paid','void','refund_due','refunded')),
  payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN
                 ('Cash','Telebirr','Bank transfer','Card','Other')),
  payment_date   DATE,
  counterparty   TEXT NOT NULL DEFAULT '',
  reference      TEXT NOT NULL DEFAULT '',
  note           TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS finance_entries_booking_unique
  ON finance_entries (booking_id) WHERE booking_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS finance_entries_recurring_period_unique
  ON finance_entries (recurring_id, recurring_period)
  WHERE recurring_id IS NOT NULL AND recurring_period IS NOT NULL;
CREATE INDEX IF NOT EXISTS finance_entries_date_type_idx
  ON finance_entries (entry_date, entry_type, status);
CREATE INDEX IF NOT EXISTS finance_entries_branch_date_idx
  ON finance_entries (branch_id, entry_date);
CREATE INDEX IF NOT EXISTS finance_entries_worker_date_idx
  ON finance_entries (worker_id, entry_date);

CREATE TABLE IF NOT EXISTS finance_payments (
  id             BIGSERIAL PRIMARY KEY,
  entry_id       BIGINT NOT NULL REFERENCES finance_entries(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund')),
  amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'Cash'
                 CHECK (payment_method IN ('Cash','Telebirr','Bank transfer','Card','Other')),
  payment_date   DATE NOT NULL,
  reference      TEXT NOT NULL DEFAULT '',
  note           TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_payments_entry_date_idx
  ON finance_payments (entry_id, payment_date);
CREATE INDEX IF NOT EXISTS finance_payments_date_method_idx
  ON finance_payments (payment_date, payment_method);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id             BIGSERIAL PRIMARY KEY,
  category       TEXT NOT NULL,
  branch_id      BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  monthly_amount NUMERIC(14,2) NOT NULL CHECK (monthly_amount > 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS finance_budgets_category_branch_unique
  ON finance_budgets (lower(category), COALESCE(branch_id, 0));

-- Backfill only bookings whose status proves confirmation happened.
INSERT INTO finance_entries (
  entry_type, source, booking_id, service_id, branch_id, worker_id,
  entry_date, category, amount, status, counterparty, reference, note
)
SELECT
  'income', 'booking', b.id, b.service_id, b.branch_id, b.worker_id,
  b.booking_date,
  CASE WHEN b.is_walk_in OR b.source = 'walk_in' THEN 'Walk-in' ELSE 'Booking/package' END,
  COALESCE(NULLIF(b.total_price, 0), s.price),
  'expected', b.customer_name, b.booking_code,
  'Automatic income from confirmed booking: ' || s.name
FROM bookings b
JOIN services s ON s.id = b.service_id
WHERE b.status IN ('confirmed', 'finished')
  AND COALESCE(NULLIF(b.total_price, 0), s.price) > 0
ON CONFLICT (booking_id) WHERE booking_id IS NOT NULL DO NOTHING;
