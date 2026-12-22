-- Worker star ratings: one rating per booking, given by the customer
-- after the appointment is finished (or finished and released).
CREATE TABLE IF NOT EXISTS worker_ratings (
  id           BIGSERIAL PRIMARY KEY,
  booking_id   BIGINT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  worker_id    BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  stars        INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment      TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  is_hidden    BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS worker_ratings_worker_visible_idx
  ON worker_ratings (worker_id, is_hidden);
CREATE INDEX IF NOT EXISTS worker_ratings_created_idx
  ON worker_ratings (created_at DESC);
