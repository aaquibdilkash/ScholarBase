-- CreateEnum
CREATE TYPE "ReviewRole" AS ENUM ('OWNER', 'REVIEWER', 'VIEWER');

-- CreateEnum
CREATE TYPE "ReviewStage" AS ENUM ('TITLE_ABSTRACT', 'FULL_TEXT', 'INCLUDED');

-- CreateEnum
CREATE TYPE "ScreeningStatus" AS ENUM ('PENDING', 'INCLUDED', 'EXCLUDED', 'MAYBE', 'CONFLICT');

-- CreateEnum
CREATE TYPE "FullTextSource" AS ENUM ('NONE', 'OA_URL', 'LOCAL_BROWSER_PDF', 'ABSTRACT_ONLY');

-- CreateEnum
CREATE TYPE "PaperOrigin" AS ENUM ('SEARCH', 'IMPORT', 'BACKWARD_SNOWBALL', 'FORWARD_SNOWBALL', 'MANUAL');

-- CreateEnum
CREATE TYPE "SearchSourceDb" AS ENUM ('OPENALEX', 'SCOPUS_IMPORT', 'WOS_IMPORT', 'PUBMED_IMPORT', 'OTHER_IMPORT');

-- CreateEnum
CREATE TYPE "ExtractionDataType" AS ENUM ('TEXT', 'LIST', 'NUMBER', 'BOOLEAN');

-- CreateTable
CREATE TABLE "LiteratureWork" (
    "id" TEXT NOT NULL,
    "openAlexId" TEXT,
    "doi" TEXT,
    "slug" TEXT,
    "title" TEXT NOT NULL,
    "authorsJson" JSONB NOT NULL DEFAULT '[]',
    "publicationYear" INTEGER,
    "abstract" TEXT,
    "journalName" TEXT,
    "journalIssn" TEXT,
    "journalId" TEXT,
    "abdcSnapshot" "AbdcTier",
    "scopusSnapshot" "Quartile",
    "wosSnapshot" "WosIndex",
    "jcrIfSnapshot" DOUBLE PRECISION,
    "oaPdfUrl" TEXT,
    "landingUrl" TEXT,
    "citationCount" INTEGER NOT NULL DEFAULT 0,
    "referencedCount" INTEGER NOT NULL DEFAULT 0,
    "referencedWorks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isEnriched" BOOLEAN NOT NULL DEFAULT false,
    "isIndexable" BOOLEAN NOT NULL DEFAULT false,
    "structuredSummary" JSONB,
    "enrichedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiteratureWork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewProject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "researchQuestion" TEXT,
    "framework" TEXT NOT NULL DEFAULT 'PICO',
    "picoBlocks" JSONB,
    "inclusionCriteria" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "exclusionCriteria" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isBlindScreening" BOOLEAN NOT NULL DEFAULT false,
    "isPublicProtocol" BOOLEAN NOT NULL DEFAULT false,
    "recordsIdentified" INTEGER NOT NULL DEFAULT 0,
    "duplicatesRemoved" INTEGER NOT NULL DEFAULT 0,
    "screenedCount" INTEGER NOT NULL DEFAULT 0,
    "excludedTitleAbstract" INTEGER NOT NULL DEFAULT 0,
    "fullTextAssessed" INTEGER NOT NULL DEFAULT 0,
    "excludedFullText" INTEGER NOT NULL DEFAULT 0,
    "includedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewCollaborator" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ReviewRole" NOT NULL DEFAULT 'REVIEWER',
    "invitedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewCollaborator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewSearchLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceDatabase" "SearchSourceDb" NOT NULL DEFAULT 'OPENALEX',
    "queryString" TEXT NOT NULL,
    "filtersJson" JSONB,
    "totalHits" INTEGER NOT NULL DEFAULT 0,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicatesSkipped" INTEGER NOT NULL DEFAULT 0,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewSearchLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewPaper" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "stage" "ReviewStage" NOT NULL DEFAULT 'TITLE_ABSTRACT',
    "finalStatus" "ScreeningStatus" NOT NULL DEFAULT 'PENDING',
    "exclusionReason" TEXT,
    "fullTextSource" "FullTextSource" NOT NULL DEFAULT 'NONE',
    "addedVia" "PaperOrigin" NOT NULL DEFAULT 'SEARCH',
    "seedPaperId" TEXT,
    "notes" TEXT,
    "qualityScore" INTEGER,
    "qualityNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewPaper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScreeningDecision" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "reviewPaperId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stage" "ReviewStage" NOT NULL,
    "decision" "ScreeningStatus" NOT NULL,
    "reasonTag" TEXT,
    "notes" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScreeningDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractionColumn" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "promptInstruction" TEXT NOT NULL,
    "dataType" "ExtractionDataType" NOT NULL DEFAULT 'TEXT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtractionColumn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractionCell" (
    "id" TEXT NOT NULL,
    "reviewPaperId" TEXT NOT NULL,
    "columnId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "verbatimQuote" TEXT,
    "sectionHint" TEXT,
    "sourceBasis" "FullTextSource" NOT NULL DEFAULT 'ABSTRACT_ONLY',
    "isQuoteVerified" BOOLEAN NOT NULL DEFAULT false,
    "editedByUser" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExtractionCell_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SynthUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "extractionsCount" INTEGER NOT NULL DEFAULT 0,
    "synthesesCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SynthUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiteratureWork_openAlexId_key" ON "LiteratureWork"("openAlexId");

-- CreateIndex
CREATE UNIQUE INDEX "LiteratureWork_doi_key" ON "LiteratureWork"("doi");

-- CreateIndex
CREATE UNIQUE INDEX "LiteratureWork_slug_key" ON "LiteratureWork"("slug");

-- CreateIndex
CREATE INDEX "LiteratureWork_isIndexable_enrichedAt_idx" ON "LiteratureWork"("isIndexable", "enrichedAt" DESC);

-- CreateIndex
CREATE INDEX "LiteratureWork_journalId_idx" ON "LiteratureWork"("journalId");

-- CreateIndex
CREATE INDEX "LiteratureWork_publicationYear_idx" ON "LiteratureWork"("publicationYear" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ReviewProject_slug_key" ON "ReviewProject"("slug");

-- CreateIndex
CREATE INDEX "ReviewProject_userId_updatedAt_idx" ON "ReviewProject"("userId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "ReviewProject_isPublicProtocol_updatedAt_idx" ON "ReviewProject"("isPublicProtocol", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "ReviewCollaborator_userId_idx" ON "ReviewCollaborator"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewCollaborator_projectId_userId_key" ON "ReviewCollaborator"("projectId", "userId");

-- CreateIndex
CREATE INDEX "ReviewSearchLog_projectId_executedAt_idx" ON "ReviewSearchLog"("projectId", "executedAt" DESC);

-- CreateIndex
CREATE INDEX "ReviewPaper_projectId_stage_finalStatus_createdAt_idx" ON "ReviewPaper"("projectId", "stage", "finalStatus", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ReviewPaper_projectId_workId_key" ON "ReviewPaper"("projectId", "workId");

-- CreateIndex
CREATE INDEX "ScreeningDecision_projectId_stage_decision_idx" ON "ScreeningDecision"("projectId", "stage", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "ScreeningDecision_reviewPaperId_userId_stage_key" ON "ScreeningDecision"("reviewPaperId", "userId", "stage");

-- CreateIndex
CREATE INDEX "ExtractionColumn_projectId_sortOrder_idx" ON "ExtractionColumn"("projectId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ExtractionColumn_projectId_key_key" ON "ExtractionColumn"("projectId", "key");

-- CreateIndex
CREATE INDEX "ExtractionCell_columnId_idx" ON "ExtractionCell"("columnId");

-- CreateIndex
CREATE UNIQUE INDEX "ExtractionCell_reviewPaperId_columnId_key" ON "ExtractionCell"("reviewPaperId", "columnId");

-- CreateIndex
CREATE UNIQUE INDEX "SynthUsage_userId_dateKey_key" ON "SynthUsage"("userId", "dateKey");

-- AddForeignKey
ALTER TABLE "LiteratureWork" ADD CONSTRAINT "LiteratureWork_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "Journal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewProject" ADD CONSTRAINT "ReviewProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewCollaborator" ADD CONSTRAINT "ReviewCollaborator_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ReviewProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewCollaborator" ADD CONSTRAINT "ReviewCollaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewSearchLog" ADD CONSTRAINT "ReviewSearchLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ReviewProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewSearchLog" ADD CONSTRAINT "ReviewSearchLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewPaper" ADD CONSTRAINT "ReviewPaper_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ReviewProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewPaper" ADD CONSTRAINT "ReviewPaper_workId_fkey" FOREIGN KEY ("workId") REFERENCES "LiteratureWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningDecision" ADD CONSTRAINT "ScreeningDecision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ReviewProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningDecision" ADD CONSTRAINT "ScreeningDecision_reviewPaperId_fkey" FOREIGN KEY ("reviewPaperId") REFERENCES "ReviewPaper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningDecision" ADD CONSTRAINT "ScreeningDecision_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionColumn" ADD CONSTRAINT "ExtractionColumn_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ReviewProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionCell" ADD CONSTRAINT "ExtractionCell_reviewPaperId_fkey" FOREIGN KEY ("reviewPaperId") REFERENCES "ReviewPaper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionCell" ADD CONSTRAINT "ExtractionCell_columnId_fkey" FOREIGN KEY ("columnId") REFERENCES "ExtractionColumn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SynthUsage" ADD CONSTRAINT "SynthUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
