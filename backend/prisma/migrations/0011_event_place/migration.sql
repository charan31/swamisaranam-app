-- An event's city or area, so Swamis see the events near them.
ALTER TABLE "CommunityEvent" ADD COLUMN "placeId" UUID;
ALTER TABLE "CommunityEvent" ADD CONSTRAINT "CommunityEvent_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;
