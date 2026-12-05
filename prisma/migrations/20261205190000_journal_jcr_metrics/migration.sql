ALTER TABLE "public"."Journal"
  ADD COLUMN "jcrImpactFactor" DOUBLE PRECISION,
  ADD COLUMN "jcrYear" INTEGER,
  ADD COLUMN "jcrQuartile" "public"."Quartile" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "jcrDisciplines" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "jcrCategoryQuartiles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "jcrTotalCitations" INTEGER,
  ADD COLUMN "jcrSourceUrl" TEXT;

UPDATE "public"."Journal"
SET "sourceDataCheckedAt" = NULL
WHERE "dataSource" = 'OPENALEX';
