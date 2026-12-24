-- Salon branches: workers belong to one branch and every booking is made
-- at the branch its worker works at. No branch rows are inserted here:
-- the owner creates real branches from the dashboard. On a database
-- that already has branches, existing workers/bookings without one are
-- backfilled to the first branch (by sort_order, then id). Databases
-- that already applied this migration are unaffected by this file.

CREATE TABLE IF NOT EXISTS branches (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  location   TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  hours      TEXT NOT NULL DEFAULT '',
  map_url    TEXT NOT NULL DEFAULT '',
  map_query  TEXT NOT NULL DEFAULT '',
  is_active  BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS branches_active_sort_idx
  ON branches (is_active, sort_order);

ALTER TABLE workers  ADD COLUMN IF NOT EXISTS branch_id BIGINT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS branch_id BIGINT;

-- Backfill to the first existing branch, when one exists.
UPDATE workers
   SET branch_id = (SELECT id FROM branches ORDER BY sort_order, id LIMIT 1)
 WHERE branch_id IS NULL;

UPDATE bookings
   SET branch_id = (SELECT id FROM branches ORDER BY sort_order, id LIMIT 1)
 WHERE branch_id IS NULL;

-- Foreign keys (RESTRICT: a branch in use cannot be deleted; the API
-- checks first and returns a friendly conflict). Added idempotently.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workers_branch_id_fk') THEN
    ALTER TABLE workers
      ADD CONSTRAINT workers_branch_id_fk
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_branch_id_fk') THEN
    ALTER TABLE bookings
      ADD CONSTRAINT bookings_branch_id_fk
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;
  END IF;
END $$;

-- New workers default to the first existing branch unless the API
-- sends another branchId. (A column default cannot be a subquery.)
DO $$
DECLARE
  first_branch_id BIGINT;
BEGIN
  SELECT id INTO first_branch_id FROM branches ORDER BY sort_order, id LIMIT 1;
  IF first_branch_id IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE workers ALTER COLUMN branch_id SET DEFAULT %s', first_branch_id);
  END IF;
END $$;

-- Require a branch once every existing row has one. A pre-branch
-- database with workers/bookings but no branch yet keeps the columns
-- nullable until the owner creates a branch and assigns them, instead
-- of inventing a placeholder branch.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM workers WHERE branch_id IS NULL) THEN
    ALTER TABLE workers ALTER COLUMN branch_id SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM bookings WHERE branch_id IS NULL) THEN
    ALTER TABLE bookings ALTER COLUMN branch_id SET NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS workers_branch_idx  ON workers (branch_id);
CREATE INDEX IF NOT EXISTS bookings_branch_idx ON bookings (branch_id);
