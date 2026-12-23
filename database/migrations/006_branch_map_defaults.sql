-- Branch Google Map defaults for databases that already ran migration 005.
-- Only the exact old starter placeholder values are changed, so any
-- location or map search the owner already edited is preserved.

-- Branch 1 keeps its shown location (Wesen, around Kota Zero); only the
-- Google Maps search words become the salon's Google name.
UPDATE branches
   SET map_query = 'Hilina Beauty Salon',
       updated_at = now()
 WHERE sort_order = 1
   AND location = 'Wesen, around Kota Zero'
   AND map_query IN ('', 'Wesen, around Kota Zero');

-- Branch 2 was a placeholder; set its shown location. Its map search is
-- only set when it is still empty/placeholder, preserving owner edits.
UPDATE branches
   SET location = 'Around Salitamret',
       updated_at = now()
 WHERE sort_order = 2
   AND location = 'Location to be added';

UPDATE branches
   SET map_query = 'Around Salitamret',
       updated_at = now()
 WHERE sort_order = 2
   AND location = 'Around Salitamret'
   AND map_query IN ('', 'Location to be added');
