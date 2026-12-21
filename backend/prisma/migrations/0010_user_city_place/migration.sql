-- Cities picked from Google Maps suggestions are stored once in "Place", and a person's city points at one.
ALTER TABLE "Place" ADD COLUMN "googleId" TEXT;
CREATE UNIQUE INDEX "Place_googleId_key" ON "Place"("googleId");

ALTER TABLE "User" ADD COLUMN "placeId" UUID;
ALTER TABLE "User" ADD CONSTRAINT "User_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "User_placeId_idx" ON "User"("placeId");
