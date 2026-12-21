-- Event details for Guru Swamy events: category, capacity, host, Google Maps link, food, other details, audience.
CREATE TYPE "EventCategory" AS ENUM ('PADI_POOJA', 'BHAJAN', 'SPECIAL_POOJA', 'MAALA_DHARANAM', 'IRUMUDI_KATTU');
CREATE TYPE "EventMeal" AS ENUM ('BIKSHA', 'ALPAHARAM');

ALTER TABLE "CommunityEvent"
  ADD COLUMN "category" "EventCategory",
  ADD COLUMN "capacity" INTEGER,
  ADD COLUMN "hostName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "hostPhone" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "mapsUrl" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "meals" "EventMeal"[] DEFAULT ARRAY[]::"EventMeal"[],
  ADD COLUMN "details" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "openToAll" BOOLEAN NOT NULL DEFAULT false;
