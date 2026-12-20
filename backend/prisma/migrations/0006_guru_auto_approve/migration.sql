-- A Guruswami can choose to approve join requests automatically.
ALTER TABLE "GuruProfile" ADD COLUMN "autoApprove" BOOLEAN NOT NULL DEFAULT false;
