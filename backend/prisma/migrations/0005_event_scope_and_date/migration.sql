-- Events from administrators (seen by everyone) next to Guruswami events, and a real start time to sort by.
CREATE TYPE "EventScope" AS ENUM ('GROUP', 'ALL');

ALTER TABLE "CommunityEvent" RENAME COLUMN "guruId" TO "authorId";
ALTER TABLE "CommunityEvent" RENAME CONSTRAINT "CommunityEvent_guruId_fkey" TO "CommunityEvent_authorId_fkey";
ALTER INDEX "CommunityEvent_guruId_createdAt_idx" RENAME TO "CommunityEvent_authorId_createdAt_idx";

ALTER TABLE "CommunityEvent"
  ADD COLUMN "scope" "EventScope" NOT NULL DEFAULT 'GROUP',
  ADD COLUMN "startsAt" TIMESTAMP(3),
  ADD COLUMN "allDay" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "CommunityEvent_scope_startsAt_idx" ON "CommunityEvent"("scope", "startsAt");
