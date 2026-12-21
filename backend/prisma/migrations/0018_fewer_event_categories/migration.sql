-- Event categories are now Padi Pooja, Bhajan and Special Pooja. Maala Dharanam and Irumudi Kattu are removed;
-- an event that had one keeps no category.
ALTER TYPE "EventCategory" RENAME TO "EventCategory_old";
CREATE TYPE "EventCategory" AS ENUM ('PADI_POOJA', 'BHAJAN', 'SPECIAL_POOJA');
UPDATE "CommunityEvent" SET "category" = NULL WHERE "category"::text IN ('MAALA_DHARANAM', 'IRUMUDI_KATTU');
ALTER TABLE "CommunityEvent" ALTER COLUMN "category" TYPE "EventCategory" USING ("category"::text::"EventCategory");
DROP TYPE "EventCategory_old";
