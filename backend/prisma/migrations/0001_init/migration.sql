-- SwamiSaranam initial schema. Written by hand to match schema.prisma.

CREATE TYPE "Role" AS ENUM ('SWAMI', 'GURUSWAMI', 'ADMIN');
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');
CREATE TYPE "DeekshaStatus" AS ENUM ('ACTIVE', 'COMPLETED');
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED');
CREATE TYPE "AssociationStatus" AS ENUM ('PENDING', 'ACTIVE', 'DECLINED', 'ENDED');
CREATE TYPE "AssociationVia" AS ENUM ('CODE', 'NEARBY', 'INVITE');
CREATE TYPE "NotificationType" AS ENUM ('POOJA_DONE', 'NIYAMAM_DONE', 'DEEKSHA_STARTED', 'JOIN_REQUEST');
CREATE TYPE "ContentCategory" AS ENUM ('SARANAM', 'THOUGHT', 'STORY', 'TATTVAM', 'BHAJAN', 'TRIVIA');
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'WITHDRAWN');
CREATE TYPE "EngagementKind" AS ENUM ('LISTEN', 'READ', 'SAVE', 'SHARE');

CREATE TABLE "User" (
  "id" UUID NOT NULL,
  "phone" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'SWAMI',
  "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
  "displayName" TEXT NOT NULL DEFAULT '',
  "language" TEXT NOT NULL DEFAULT 'te',
  "city" TEXT NOT NULL DEFAULT '',
  "priorDeekshas" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

CREATE TABLE "OtpChallenge" (
  "id" UUID NOT NULL,
  "phone" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OtpChallenge_phone_createdAt_idx" ON "OtpChallenge"("phone", "createdAt");

CREATE TABLE "Session" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

CREATE TABLE "Place" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "district" TEXT NOT NULL DEFAULT '',
  "state" TEXT NOT NULL DEFAULT '',
  "lat" DOUBLE PRECISION NOT NULL,
  "lon" DOUBLE PRECISION NOT NULL,
  CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Place_name_state_key" ON "Place"("name", "state");
CREATE INDEX "Place_name_idx" ON "Place"("name");

CREATE TABLE "DeekshaRecord" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "title" TEXT NOT NULL DEFAULT '',
  "status" "DeekshaStatus" NOT NULL DEFAULT 'ACTIVE',
  "startDate" DATE NOT NULL,
  "yatraDate" DATE,
  "endDate" DATE,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeekshaRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeekshaRecord_userId_sequence_key" ON "DeekshaRecord"("userId", "sequence");
CREATE INDEX "DeekshaRecord_userId_status_idx" ON "DeekshaRecord"("userId", "status");
-- At most one active Deeksha per Swami.
CREATE UNIQUE INDEX "DeekshaRecord_one_active" ON "DeekshaRecord"("userId") WHERE "status" = 'ACTIVE';

CREATE TABLE "DeekshaGuruTag" (
  "id" UUID NOT NULL,
  "deekshaId" UUID NOT NULL,
  "guruUserId" UUID,
  "guruName" TEXT NOT NULL,
  "fromDate" DATE NOT NULL,
  "toDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeekshaGuruTag_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DeekshaGuruTag_deekshaId_idx" ON "DeekshaGuruTag"("deekshaId");

CREATE TABLE "GuruApplication" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "fullName" TEXT NOT NULL,
  "location" TEXT NOT NULL,
  "deekshaCount" INTEGER NOT NULL,
  "pilgrimageCount" INTEGER NOT NULL,
  "firstPilgrimYear" INTEGER,
  "experience" TEXT NOT NULL,
  "referees" TEXT NOT NULL DEFAULT '',
  "reviewerId" UUID,
  "decisionNote" TEXT NOT NULL DEFAULT '',
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GuruApplication_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GuruApplication_userId_key" ON "GuruApplication"("userId");
CREATE INDEX "GuruApplication_status_submittedAt_idx" ON "GuruApplication"("status", "submittedAt");

CREATE TABLE "GuruProfile" (
  "userId" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "intro" TEXT NOT NULL DEFAULT '',
  "location" TEXT NOT NULL DEFAULT '',
  "lat" DOUBLE PRECISION,
  "lon" DOUBLE PRECISION,
  "firstPilgrimYear" INTEGER,
  "pilgrimageCount" INTEGER NOT NULL DEFAULT 0,
  "showPilgrimages" BOOLEAN NOT NULL DEFAULT true,
  "showMemberCount" BOOLEAN NOT NULL DEFAULT false,
  "appearInNearby" BOOLEAN NOT NULL DEFAULT false,
  "notifyPooja" BOOLEAN NOT NULL DEFAULT true,
  "notifyNiyamam" BOOLEAN NOT NULL DEFAULT true,
  "notifyDeeksha" BOOLEAN NOT NULL DEFAULT true,
  "notifyRequest" BOOLEAN NOT NULL DEFAULT true,
  "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedById" UUID,
  "deactivatedNote" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "GuruProfile_pkey" PRIMARY KEY ("userId")
);
CREATE UNIQUE INDEX "GuruProfile_code_key" ON "GuruProfile"("code");
CREATE INDEX "GuruProfile_active_appearInNearby_idx" ON "GuruProfile"("active", "appearInNearby");

CREATE TABLE "Association" (
  "id" UUID NOT NULL,
  "swamiId" UUID NOT NULL,
  "guruId" UUID NOT NULL,
  "status" "AssociationStatus" NOT NULL DEFAULT 'PENDING',
  "via" "AssociationVia" NOT NULL,
  "shareDeeksha" BOOLEAN NOT NULL DEFAULT false,
  "sharePooja" BOOLEAN NOT NULL DEFAULT false,
  "shareNiyamam" BOOLEAN NOT NULL DEFAULT false,
  "shareIrumudi" BOOLEAN NOT NULL DEFAULT false,
  "shareHistory" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "Association_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Association_swamiId_status_idx" ON "Association"("swamiId", "status");
CREATE INDEX "Association_guruId_status_idx" ON "Association"("guruId", "status");
-- One open (pending or active) link per Swami and Guruswami pair.
CREATE UNIQUE INDEX "Association_one_open" ON "Association"("swamiId", "guruId") WHERE "status" IN ('PENDING', 'ACTIVE');

CREATE TABLE "PoojaDay" (
  "userId" UUID NOT NULL,
  "day" DATE NOT NULL,
  "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PoojaDay_pkey" PRIMARY KEY ("userId", "day")
);

CREATE TABLE "NiyamamDay" (
  "userId" UUID NOT NULL,
  "day" DATE NOT NULL,
  "done" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  CONSTRAINT "NiyamamDay_pkey" PRIMARY KEY ("userId", "day")
);

CREATE TABLE "Notification" (
  "id" UUID NOT NULL,
  "recipientId" UUID NOT NULL,
  "actorId" UUID,
  "type" "NotificationType" NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "Notification"("recipientId", "createdAt");

CREATE TABLE "IrumudiList" (
  "guruId" UUID NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IrumudiList_pkey" PRIMARY KEY ("guruId")
);

CREATE TABLE "IrumudiItem" (
  "id" UUID NOT NULL,
  "guruId" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  CONSTRAINT "IrumudiItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "IrumudiItem_guruId_position_idx" ON "IrumudiItem"("guruId", "position");

CREATE TABLE "IrumudiTick" (
  "userId" UUID NOT NULL,
  "itemId" UUID NOT NULL,
  CONSTRAINT "IrumudiTick_pkey" PRIMARY KEY ("userId", "itemId")
);

CREATE TABLE "ContentItem" (
  "id" UUID NOT NULL,
  "category" "ContentCategory" NOT NULL,
  "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
  "titleTe" TEXT NOT NULL DEFAULT '',
  "titleEn" TEXT NOT NULL DEFAULT '',
  "textTe" TEXT NOT NULL DEFAULT '',
  "textEn" TEXT NOT NULL DEFAULT '',
  "transliteration" TEXT NOT NULL DEFAULT '',
  "meaningTe" TEXT NOT NULL DEFAULT '',
  "audioRef" TEXT NOT NULL DEFAULT '',
  "imageRef" TEXT NOT NULL DEFAULT '',
  "source" TEXT NOT NULL DEFAULT '',
  "reviewerName" TEXT NOT NULL DEFAULT '',
  "reviewedAt" TIMESTAMP(3),
  "publishFrom" DATE NOT NULL,
  "expireOn" DATE,
  "festival" TEXT NOT NULL DEFAULT '',
  "onDate" DATE,
  "createdById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ContentItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ContentItem_category_status_idx" ON "ContentItem"("category", "status");

CREATE TABLE "Festival" (
  "day" DATE NOT NULL,
  "name" TEXT NOT NULL,
  CONSTRAINT "Festival_pkey" PRIMARY KEY ("day")
);

CREATE TABLE "Favourite" (
  "userId" UUID NOT NULL,
  "contentId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Favourite_pkey" PRIMARY KEY ("userId", "contentId")
);

CREATE TABLE "ContentEngagementDaily" (
  "contentId" UUID NOT NULL,
  "kind" "EngagementKind" NOT NULL,
  "day" DATE NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ContentEngagementDaily_pkey" PRIMARY KEY ("contentId", "kind", "day")
);

CREATE TABLE "AuditLog" (
  "id" UUID NOT NULL,
  "actorId" UUID,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeekshaRecord" ADD CONSTRAINT "DeekshaRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeekshaGuruTag" ADD CONSTRAINT "DeekshaGuruTag_deekshaId_fkey" FOREIGN KEY ("deekshaId") REFERENCES "DeekshaRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GuruApplication" ADD CONSTRAINT "GuruApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GuruApplication" ADD CONSTRAINT "GuruApplication_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GuruProfile" ADD CONSTRAINT "GuruProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Association" ADD CONSTRAINT "Association_swamiId_fkey" FOREIGN KEY ("swamiId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Association" ADD CONSTRAINT "Association_guruId_fkey" FOREIGN KEY ("guruId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PoojaDay" ADD CONSTRAINT "PoojaDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NiyamamDay" ADD CONSTRAINT "NiyamamDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IrumudiList" ADD CONSTRAINT "IrumudiList_guruId_fkey" FOREIGN KEY ("guruId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IrumudiItem" ADD CONSTRAINT "IrumudiItem_guruId_fkey" FOREIGN KEY ("guruId") REFERENCES "IrumudiList"("guruId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IrumudiTick" ADD CONSTRAINT "IrumudiTick_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IrumudiTick" ADD CONSTRAINT "IrumudiTick_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "IrumudiItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentItem" ADD CONSTRAINT "ContentItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Favourite" ADD CONSTRAINT "Favourite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Favourite" ADD CONSTRAINT "Favourite_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentEngagementDaily" ADD CONSTRAINT "ContentEngagementDaily_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
