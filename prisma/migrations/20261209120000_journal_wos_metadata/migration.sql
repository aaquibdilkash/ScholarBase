ALTER TABLE "public"."Journal"
  ADD COLUMN "wosIndexes" "public"."WosIndex"[] NOT NULL DEFAULT ARRAY[]::"public"."WosIndex"[],
  ADD COLUMN "wosCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "wosDataVersion" TEXT;

UPDATE "public"."Journal"
SET "sourceDataCheckedAt" = NULL
WHERE "dataSource" = 'OPENALEX';
