-- AlterTable: add optional stimulus image URL per survey question
ALTER TABLE "SurveyQuestion"
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
