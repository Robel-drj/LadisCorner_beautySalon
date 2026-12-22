-- Beauty salon schema (PostgreSQL).
-- IDs are integers in the database; the API always sends them as strings.

CREATE TABLE IF NOT EXISTS owners (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  email         TEXT UNIQUE,
  name          TEXT NOT NULL DEFAULT 'Salon Owner',
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Single-row table (id = 1) holding public site content + theme.
CREATE TABLE IF NOT EXISTS salon_settings (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  name           TEXT NOT NULL DEFAULT 'Ladies Corner Beauty Salon',
  tagline        TEXT NOT NULL DEFAULT '',
  description    TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL DEFAULT '',
  email          TEXT NOT NULL DEFAULT '',
  telegram       TEXT NOT NULL DEFAULT '',
  instagram      TEXT NOT NULL DEFAULT '',
  tiktok         TEXT NOT NULL DEFAULT '',
  address        TEXT NOT NULL DEFAULT '',
  map_url        TEXT NOT NULL DEFAULT '',
  hero_title     TEXT NOT NULL DEFAULT '',
  hero_subtitle  TEXT NOT NULL DEFAULT '',
  hero_image_url TEXT NOT NULL DEFAULT '',
  about_title    TEXT NOT NULL DEFAULT '',
  about_text     TEXT NOT NULL DEFAULT '',
  currency       TEXT NOT NULL DEFAULT 'ETB',
  open_time      TIME NOT NULL DEFAULT '09:00',
  close_time     TIME NOT NULL DEFAULT '20:00',
  slot_minutes   INTEGER NOT NULL DEFAULT 60 CHECK (slot_minutes BETWEEN 5 AND 480),
  open_days      INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4,5,6], -- 0=Sunday .. 6=Saturday
  theme          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (open_time < close_time)
);

CREATE TABLE IF NOT EXISTS services (
  id               BIGSERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  slug             TEXT NOT NULL UNIQUE,
  category         TEXT NOT NULL DEFAULT 'Hair',
  description      TEXT NOT NULL DEFAULT '',
  price            NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency         TEXT NOT NULL DEFAULT 'ETB',
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 5 AND 720),
  image_url        TEXT NOT NULL DEFAULT '',
  is_active        BOOLEAN NOT NULL DEFAULT true,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workers (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'Stylist',
  specialties TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  bio         TEXT NOT NULL DEFAULT '',
  rating      NUMERIC(3,2) NOT NULL DEFAULT 5 CHECK (rating BETWEEN 0 AND 5),
  image_url   TEXT NOT NULL DEFAULT '',
  is_active   BOOLEAN NOT NULL DEFAULT true,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Optional explicit worker -> service links. When a worker has no links,
-- the API falls back to matching service category against specialties.
CREATE TABLE IF NOT EXISTS worker_services (
  worker_id  BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  service_id BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  PRIMARY KEY (worker_id, service_id)
);

CREATE TABLE IF NOT EXISTS gallery_items (
  id         BIGSERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'Hair',
  image_url  TEXT NOT NULL,
  caption    TEXT NOT NULL DEFAULT '',
  is_active  BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id            BIGSERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  service_name  TEXT NOT NULL DEFAULT '',
  rating        NUMERIC(3,2) NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT NOT NULL,
  is_published  BOOLEAN NOT NULL DEFAULT true,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS faqs (
  id           BIGSERIAL PRIMARY KEY,
  question     TEXT NOT NULL,
  answer       TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id               BIGSERIAL PRIMARY KEY,
  booking_code     TEXT NOT NULL,
  service_id       BIGINT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  worker_id        BIGINT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
  booking_date     DATE NOT NULL,
  start_time       TIME NOT NULL,
  end_time         TIME NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 5 AND 720),
  customer_name    TEXT NOT NULL,
  customer_phone   TEXT NOT NULL,
  customer_email   TEXT,
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','confirmed','finished',
                                     'cancelled','no-show','released')),
  notes            TEXT NOT NULL DEFAULT '',
  source           TEXT NOT NULL DEFAULT 'online'
                   CHECK (source IN ('online','walk_in','owner')),
  is_walk_in       BOOLEAN NOT NULL DEFAULT false,
  total_price      NUMERIC(12,2),
  currency         TEXT NOT NULL DEFAULT 'ETB',
  cancelled_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CONSTRAINT bookings_booking_code_unique UNIQUE (booking_code)
);

-- Conflict prevention backstop: one worker can hold only one active
-- (pending/confirmed/finished) booking per date + start time.
-- Cancelled / no-show / released bookings are excluded, so their
-- slots become bookable again. The API additionally checks time-range
-- overlap inside a transaction (a 150-minute service blocks later slots).
CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_slot_unique
  ON bookings (worker_id, booking_date, start_time)
  WHERE status IN ('pending', 'confirmed', 'finished');

CREATE INDEX IF NOT EXISTS bookings_date_status_idx
  ON bookings (booking_date, status);
CREATE INDEX IF NOT EXISTS bookings_worker_date_idx
  ON bookings (worker_id, booking_date);

-- Owner-blocked times. worker_id NULL means the whole salon is blocked.
CREATE TABLE IF NOT EXISTS blocked_slots (
  id         BIGSERIAL PRIMARY KEY,
  worker_id  BIGINT REFERENCES workers(id) ON DELETE CASCADE,
  block_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS blocked_slots_date_idx
  ON blocked_slots (block_date);
CREATE INDEX IF NOT EXISTS services_active_sort_idx
  ON services (is_active, sort_order);
CREATE INDEX IF NOT EXISTS workers_active_sort_idx
  ON workers (is_active, sort_order);
CREATE INDEX IF NOT EXISTS gallery_active_sort_idx
  ON gallery_items (is_active, sort_order);
