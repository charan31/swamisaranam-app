-- Progress sharing now starts on for new links. Existing links keep the choices their Swamis made.
ALTER TABLE "Association" ALTER COLUMN "shareDeeksha" SET DEFAULT true,
ALTER COLUMN "sharePooja" SET DEFAULT true,
ALTER COLUMN "shareNiyamam" SET DEFAULT true,
ALTER COLUMN "shareIrumudi" SET DEFAULT true,
ALTER COLUMN "shareHistory" SET DEFAULT true;
