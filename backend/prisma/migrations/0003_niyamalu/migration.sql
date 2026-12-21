-- Niyamalu: the list lives on the Deeksha and today's ticks live on the day, so every screen shows the same thing.
ALTER TABLE "DeekshaRecord" ADD COLUMN "niyamalu" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "NiyamamDay" ADD COLUMN "doneItems" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- A Deeksha that is already running gets the same starting list new ones get. The Swami can edit it.
UPDATE "DeekshaRecord"
SET "niyamalu" = ARRAY['Dawn bath and pooja','Black dress','Evening bhajan','Sattvic food only','No footwear']
WHERE "status" = 'ACTIVE' AND cardinality("niyamalu") = 0;
