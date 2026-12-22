-- Rename the salon from the old demo name to Ladies Corner Beauty Salon.
-- Safe for an existing database: only rows/fields still holding the exact
-- old demo values are changed. Owner edits to other wording, pictures,
-- prices, workers and all bookings are left untouched.
-- Idempotent: safe to run more than once.

ALTER TABLE salon_settings
  ALTER COLUMN name SET DEFAULT 'Ladies Corner Beauty Salon';

UPDATE salon_settings
SET name = 'Ladies Corner Beauty Salon'
WHERE name = 'Lulit Beauty Salon';

UPDATE salon_settings
SET hero_subtitle = replace(hero_subtitle, 'Lulit Beauty Salon', 'Ladies Corner Beauty Salon')
WHERE hero_subtitle LIKE '%Lulit Beauty Salon%';

UPDATE salon_settings
SET email = 'hello@ladiescornerbeauty.example'
WHERE email = 'hello@lulitbeauty.example';

UPDATE salon_settings
SET telegram = '@LadiesCornerBeautySalon'
WHERE telegram = '@LulitBeautySalon';

UPDATE salon_settings
SET instagram = '@ladies.corner.beauty'
WHERE instagram = '@lulit.beauty.bole';

UPDATE salon_settings
SET tiktok = '@ladiescornerbeauty'
WHERE tiktok = '@lulitbeautybole';

-- Owner-editable website content (added by 002_website_content.sql).
-- Each field is changed only if it still holds the old demo value.
UPDATE salon_settings
SET content = jsonb_set(content, '{headerBrand}', '"Ladies Corner"'::jsonb)
WHERE content ->> 'headerBrand' = 'Lulit';

UPDATE salon_settings
SET content = jsonb_set(content, '{headerSubtitle}', '"BEAUTY SALON · የውበት ሳሎን"'::jsonb)
WHERE content ->> 'headerSubtitle' = 'BEAUTY SALON · ሉሊት';

UPDATE salon_settings
SET content = jsonb_set(
      content,
      '{heroText}',
      to_jsonb(replace(content ->> 'heroText', 'Lulit Beauty Salon', 'Ladies Corner Beauty Salon'))
    )
WHERE content ->> 'heroText' LIKE '%Lulit Beauty Salon%';

UPDATE salon_settings
SET content = jsonb_set(content, '{footerTitle}', '"Ladies Corner Beauty Salon · የውበት ሳሎን"'::jsonb)
WHERE content ->> 'footerTitle' = 'Lulit Beauty Salon · ሉሊት የውበት ሳሎን';
