-- Niyamalu a Guruswami sets for every Swami linked to them.
ALTER TABLE "GuruProfile" ADD COLUMN "niyamalu" TEXT[] DEFAULT ARRAY[]::TEXT[];
