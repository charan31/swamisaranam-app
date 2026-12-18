-- Events a Guruswami posts for linked Swamis.
CREATE TABLE "CommunityEvent" (
  "id" UUID NOT NULL,
  "guruId" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "whenText" TEXT NOT NULL DEFAULT '',
  "venue" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CommunityEvent_guruId_createdAt_idx" ON "CommunityEvent"("guruId", "createdAt");
ALTER TABLE "CommunityEvent" ADD CONSTRAINT "CommunityEvent_guruId_fkey" FOREIGN KEY ("guruId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
