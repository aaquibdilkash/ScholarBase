-- CreateEnum
CREATE TYPE "SurveyVisibility" AS ENUM ('PUBLIC', 'UNLISTED');

-- CreateEnum
CREATE TYPE "SurveyTimestampPrivacy" AS ENUM ('EXACT', 'DAY', 'NONE');

-- AlterEnum
ALTER TYPE "SurveyQuestionType" ADD VALUE IF NOT EXISTS 'NUMBER';
ALTER TYPE "SurveyQuestionType" ADD VALUE IF NOT EXISTS 'SLIDER';
ALTER TYPE "SurveyQuestionType" ADD VALUE IF NOT EXISTS 'RANKING';
ALTER TYPE "SurveyQuestionType" ADD VALUE IF NOT EXISTS 'CONSTANT_SUM';
ALTER TYPE "SurveyQuestionType" ADD VALUE IF NOT EXISTS 'INFO_BLOCK';

-- AlterTable: ResearchSurvey
ALTER TABLE "ResearchSurvey"
  ADD COLUMN IF NOT EXISTS "visibility" "SurveyVisibility" NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN IF NOT EXISTS "accessCode" TEXT,
  ADD COLUMN IF NOT EXISTS "closesAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "responseQuota" INTEGER,
  ADD COLUMN IF NOT EXISTS "irbProtocolId" TEXT,
  ADD COLUMN IF NOT EXISTS "institutionName" TEXT,
  ADD COLUMN IF NOT EXISTS "completionCode" TEXT,
  ADD COLUMN IF NOT EXISTS "completionRedirectUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "screenOutRedirectUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "timestampPrivacy" "SurveyTimestampPrivacy" NOT NULL DEFAULT 'EXACT';

-- AlterTable: SurveyBlock
ALTER TABLE "SurveyBlock"
  ADD COLUMN IF NOT EXISTS "randomizerGroup" TEXT;

-- AlterTable: SurveyQuestion
ALTER TABLE "SurveyQuestion"
  ADD COLUMN IF NOT EXISTS "isAttentionCheck" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "attentionCheckAnswer" TEXT;

-- AlterTable: SurveyResponse
ALTER TABLE "SurveyResponse"
  ADD COLUMN IF NOT EXISTS "meta" JSONB,
  ADD COLUMN IF NOT EXISTS "assignedCondition" TEXT,
  ADD COLUMN IF NOT EXISTS "screenedOut" BOOLEAN NOT NULL DEFAULT false;
