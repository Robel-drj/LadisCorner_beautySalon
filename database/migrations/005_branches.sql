-- Salon branches: workers belong to one branch and every booking is made
-- at the branch its worker works at. Existing workers/bookings are
-- backfilled to Branch 1 (the first branch by sort_order, then id).
-- Safe to re-run: the two starter branches are only inserted when the
-- branches table is completely empty, so owner edits are never overwritten.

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

-- Starter branches, only when no branch exists yet.
INSERT INTO branches (name, location, phone, hours, map_url, map_query, is_active, sort_order)
SELECT v.name, v.location, '', '', '', v.map_query, true, v.sort_order
  FROM (VALUES
    ('Branch 1', 'Wesen, around Kota Zero', 'Hilina Beauty Salon', 1),
    ('Branch 2', 'Around Salitamret', 'Around Salitamret', 2)
  ) AS v(name, location, map_query, sort_order)
 WHERE NOT EXISTS (SELECT 1 FROM branches);

ALTER TABLE workers  ADD COLUMN IF NOT EXISTS branch_id BIGINT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS branch_id BIGINT;

-- Backfill everything that has no branch yet to Branch 1 (first branch).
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

-- New workers default to Branch 1 unless the API sends another branchId.
-- (A column default cannot be a subquery, so bake in Branch 1's id.)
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

ALTER TABLE workers  ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE bookings ALTER COLUMN branch_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS workers_branch_idx  ON workers (branch_id);
CREATE INDEX IF NOT EXISTS bookings_branch_idx ON bookings (branch_id);
