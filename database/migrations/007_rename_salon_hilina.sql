-- Rename seeded Ladies Corner values to Hilina Beauty Salon and Spa.
-- Only values still containing the old seeded name are changed; a different
-- owner-customized name/wording is preserved. Idempotent.

ALTER TABLE salon_settings
  ALTER COLUMN name SET DEFAULT 'Hilina Beauty Salon and Spa';

UPDATE salon_settings
SET name = replace(name, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa')
WHERE name LIKE '%Ladies Corner Beauty Salon%';

UPDATE salon_settings
SET name = 'Hilina Beauty Salon and Spa'
WHERE name = 'Ladies Corner';

-- Legacy text columns that can still feed defaults/descriptions.
UPDATE salon_settings
SET tagline = replace(tagline, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'),
    description = replace(description, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'),
    hero_title = replace(hero_title, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'),
    hero_subtitle = replace(hero_subtitle, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'),
    about_title = replace(about_title, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'),
    about_text = replace(about_text, 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa')
WHERE tagline LIKE '%Ladies Corner Beauty Salon%'
   OR description LIKE '%Ladies Corner Beauty Salon%'
   OR hero_title LIKE '%Ladies Corner Beauty Salon%'
   OR hero_subtitle LIKE '%Ladies Corner Beauty Salon%'
   OR about_title LIKE '%Ladies Corner Beauty Salon%'
   OR about_text LIKE '%Ladies Corner Beauty Salon%';

-- Seeded placeholder contacts only; real owner-entered contacts stay.
UPDATE salon_settings SET email = 'hello@hilinabeauty.example'
WHERE email = 'hello@ladiescornerbeauty.example';
UPDATE salon_settings SET telegram = '@HilinaBeautySalon'
WHERE telegram = '@LadiesCornerBeautySalon';
UPDATE salon_settings SET instagram = '@hilina.beauty.salon'
WHERE instagram = '@ladies.corner.beauty';
UPDATE salon_settings SET tiktok = '@hilinabeautysalon'
WHERE tiktok = '@ladiescornerbeauty';

-- Owner-editable website content JSON.
UPDATE salon_settings
SET content = jsonb_set(content, '{headerBrand}', '"Hilina Beauty Salon"'::jsonb)
WHERE content ->> 'headerBrand' IN ('Ladies Corner', 'Ladies Corner Beauty Salon');

UPDATE salon_settings
SET content = jsonb_set(
      content,
      '{heroText}',
      to_jsonb(replace(content ->> 'heroText', 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'))
    )
WHERE content ->> 'heroText' LIKE '%Ladies Corner Beauty Salon%';

UPDATE salon_settings
SET content = jsonb_set(
      content,
      '{footerTitle}',
      to_jsonb(replace(content ->> 'footerTitle', 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa'))
    )
WHERE content ->> 'footerTitle' LIKE '%Ladies Corner Beauty Salon%';

-- Any other known content text fields still carrying the old seeded name.
UPDATE salon_settings
SET content = jsonb_set(content, '{footerText}',
      to_jsonb(replace(content ->> 'footerText', 'Ladies Corner Beauty Salon', 'Hilina Beauty Salon and Spa')))
WHERE content ->> 'footerText' LIKE '%Ladies Corner Beauty Salon%';

UPDATE owners
SET name = 'Hilina Beauty Salon and Spa'
WHERE name IN ('Ladies Corner', 'Ladies Corner Beauty Salon');
