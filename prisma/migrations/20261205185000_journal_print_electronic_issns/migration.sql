ALTER TABLE "public"."Journal"
  ADD COLUMN "printIssn" TEXT,
  ADD COLUMN "electronicIssn" TEXT;

UPDATE "public"."Journal"
SET "sourceDataCheckedAt" = NULL
WHERE "dataSource" = 'OPENALEX';

CREATE INDEX IF NOT EXISTS "Journal_printIssn_trgm_idx"
  ON "public"."Journal" USING gin ("printIssn" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Journal_electronicIssn_trgm_idx"
  ON "public"."Journal" USING gin ("electronicIssn" gin_trgm_ops);
