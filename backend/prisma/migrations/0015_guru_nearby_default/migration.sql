-- Verified Guruswamis appear in nearby search by default (city or area only). A Guruswami can still turn it off.
ALTER TABLE "GuruProfile" ALTER COLUMN "appearInNearby" SET DEFAULT true;

-- Turn it on for active Guruswamis who could never have turned it on: switching it on needed a place, so a
-- Guruswami with no place of their own has never chosen it. Deactivated Guruswamis stay hidden.
UPDATE "GuruProfile" SET "appearInNearby" = true WHERE "appearInNearby" = false AND "lat" IS NULL AND "active" = true;
