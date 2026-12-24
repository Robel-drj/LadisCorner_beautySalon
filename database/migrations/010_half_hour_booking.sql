-- Half-hour booking starts: customers can book 5:00, 5:30, 6:00 ...
-- Existing databases saved the old 60-minute step; bring any larger
-- value down to 30. A smaller owner-chosen step (e.g. 15) is kept.
-- Idempotent: running it again changes nothing.

UPDATE salon_settings
   SET slot_minutes = 30
 WHERE slot_minutes > 30;

ALTER TABLE salon_settings
  ALTER COLUMN slot_minutes SET DEFAULT 30;
