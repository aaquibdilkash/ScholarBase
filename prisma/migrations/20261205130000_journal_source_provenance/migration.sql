ALTER TABLE "public"."Journal"
  ADD COLUMN "aboutGeneratedAt" TIMESTAMP(3),
  ADD COLUMN "aboutGenerationModel" TEXT,
  ADD COLUMN "scopusDataVersion" TEXT,
  ADD COLUMN "abdcYear" INTEGER,
  ADD COLUMN "sjrYear" INTEGER,
  ADD COLUMN "sjrSourceUrl" TEXT,
  ADD COLUMN "sourceDataCheckedAt" TIMESTAMP(3);

CREATE INDEX "Journal_dataSource_isDeleted_sourceDataCheckedAt_createdAt_idx"
  ON "public"."Journal"("dataSource", "isDeleted", "sourceDataCheckedAt", "createdAt" ASC);
