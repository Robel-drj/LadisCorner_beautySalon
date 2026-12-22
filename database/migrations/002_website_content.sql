-- Owner-editable website wording/pictures for every part of the page
-- (hero/Wedding season, Hair/Makeup/Nails doors, bridal banner,
-- small friendly place, headings, FAQ, footer, ...).
-- Idempotent: safe to run more than once.
ALTER TABLE salon_settings
  ADD COLUMN IF NOT EXISTS content JSONB NOT NULL DEFAULT '{}'::jsonb;
