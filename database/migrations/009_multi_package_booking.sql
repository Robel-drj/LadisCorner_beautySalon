-- Multi-package bookings: one booking can contain one or more packages.
-- bookings.service_id stays as the primary/first package for compatibility;
-- booking_services stores every selected package with the price/duration
-- snapshot shown to the customer when the booking was made.

CREATE TABLE IF NOT EXISTS booking_services (
  id               BIGSERIAL PRIMARY KEY,
  booking_id       BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  service_id       BIGINT REFERENCES services(id) ON DELETE SET NULL,
  service_name     TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT '',
  price            NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (booking_id, service_id)
);

CREATE INDEX IF NOT EXISTS booking_services_booking_idx
  ON booking_services (booking_id, sort_order, id);
CREATE INDEX IF NOT EXISTS booking_services_service_idx
  ON booking_services (service_id);

-- Backfill every existing single-service booking once. The snapshot price
-- prefers the booking's saved total (what the customer was charged) and
-- falls back to the current service price.
INSERT INTO booking_services (
  booking_id, service_id, service_name, category, price,
  duration_minutes, sort_order
)
SELECT
  b.id, b.service_id, s.name, s.category,
  COALESCE(NULLIF(b.total_price, 0), s.price),
  COALESCE(NULLIF(b.duration_minutes, 0), s.duration_minutes),
  0
FROM bookings b
JOIN services s ON s.id = b.service_id
ON CONFLICT (booking_id, service_id) DO NOTHING;

-- Combined packages can legitimately last longer than one service.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'bookings_duration_minutes_check'
       AND pg_get_constraintdef(oid) LIKE '%720%'
  ) THEN
    ALTER TABLE bookings DROP CONSTRAINT bookings_duration_minutes_check;
    ALTER TABLE bookings
      ADD CONSTRAINT bookings_duration_minutes_check CHECK (duration_minutes > 0);
  END IF;
END $$;
