-- Add ADJUDICATOR role to ReviewRole enum (idempotent).
ALTER TYPE "ReviewRole" ADD VALUE IF NOT EXISTS 'ADJUDICATOR';

-- Add DB-backed Quality Appraisal, Meta-Analysis, and Zenodo DOI fields to ReviewProject.
ALTER TABLE "ReviewProject"
  ADD COLUMN IF NOT EXISTS "qualityAppraisalJson" JSONB,
  ADD COLUMN IF NOT EXISTS "metaAnalysisJson" JSONB,
  ADD COLUMN IF NOT EXISTS "zenodoDepositId" TEXT,
  ADD COLUMN IF NOT EXISTS "zenodoDoi" TEXT,
  ADD COLUMN IF NOT EXISTS "zenodoRecordUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "zenodoMintedAt" TIMESTAMP(3);
