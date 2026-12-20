-- Interested or not interested, one answer per person per event.
CREATE TABLE "EventResponse" (
  "eventId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "interested" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EventResponse_pkey" PRIMARY KEY ("eventId", "userId")
);
CREATE INDEX "EventResponse_userId_idx" ON "EventResponse"("userId");
ALTER TABLE "EventResponse" ADD CONSTRAINT "EventResponse_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CommunityEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventResponse" ADD CONSTRAINT "EventResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
