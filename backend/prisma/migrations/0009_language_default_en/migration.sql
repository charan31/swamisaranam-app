-- New accounts start in English. Existing accounts keep the language they chose.
ALTER TABLE "User" ALTER COLUMN "language" SET DEFAULT 'en';
