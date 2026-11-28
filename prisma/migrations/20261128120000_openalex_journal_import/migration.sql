-- OpenAlex provenance and catalog metadata for journals.
CREATE TYPE "public"."JournalDataSource" AS ENUM ('USER', 'OPENALEX');
CREATE TYPE "public"."JournalIndexStatus" AS ENUM ('UNKNOWN', 'VERIFIED', 'NOT_FOUND', 'UNAVAILABLE', 'STALE');

ALTER TABLE "public"."Journal"
  ADD COLUMN "dataSource" "public"."JournalDataSource" NOT NULL DEFAULT 'USER',
  ADD COLUMN "openAlexId" TEXT,
  ADD COLUMN "openAlexUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "openAlexFirstPublicationYear" INTEGER,
  ADD COLUMN "openAlexLastPublicationYear" INTEGER,
  ADD COLUMN "openAlexWorksCount" INTEGER,
  ADD COLUMN "openAlexCitedByCount" INTEGER,
  ADD COLUMN "openAlexHIndex" INTEGER,
  ADD COLUMN "openAlexTwoYearMeanCitedness" DOUBLE PRECISION,
  ADD COLUMN "openAlexIsCore" BOOLEAN,
  ADD COLUMN "openAlexDoajListed" BOOLEAN,
  ADD COLUMN "openAlexTopics" JSONB,
  ADD COLUMN "openAlexListedIn" JSONB,
  ADD COLUMN "aboutSourceUrl" TEXT,
  ADD COLUMN "aboutFetchedAt" TIMESTAMP(3),
  ADD COLUMN "scopusIndexStatus" "public"."JournalIndexStatus" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "scopusCheckedAt" TIMESTAMP(3),
  ADD COLUMN "scopusSourceUrl" TEXT,
  ADD COLUMN "abdcIndexStatus" "public"."JournalIndexStatus" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "abdcCheckedAt" TIMESTAMP(3),
  ADD COLUMN "abdcSourceUrl" TEXT,
  ADD COLUMN "wosIndexStatus" "public"."JournalIndexStatus" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "wosCheckedAt" TIMESTAMP(3),
  ADD COLUMN "wosSourceUrl" TEXT;

CREATE UNIQUE INDEX "Journal_openAlexId_key"
  ON "public"."Journal"("openAlexId");

CREATE INDEX "Journal_dataSource_isDeleted_createdAt_idx"
  ON "public"."Journal"("dataSource", "isDeleted", "createdAt" DESC);
