-- Guruswami codes become "AYY-" and four digits (AYY-1000 to AYY-9999), easy to remember.
-- Each existing code that is not in that form gets a new random number that no one else has.
DO $$
DECLARE
  g RECORD;
  n TEXT;
BEGIN
  FOR g IN SELECT "userId" FROM "GuruProfile" WHERE code !~ '^AYY-[1-9][0-9]{3}$' LOOP
    LOOP
      n := 'AYY-' || (1000 + floor(random() * 9000))::int;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM "GuruProfile" WHERE code = n);
    END LOOP;
    UPDATE "GuruProfile" SET code = n WHERE "userId" = g."userId";
  END LOOP;
END $$;
