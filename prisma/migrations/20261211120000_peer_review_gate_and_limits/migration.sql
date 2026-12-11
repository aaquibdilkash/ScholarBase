-- Batch 2: Reviewer invitation gating, venue blinding policy, and optional per-edition submission limits.

DO $$ BEGIN
  CREATE TYPE "ReviewModel" AS ENUM ('DOUBLE_BLIND', 'SINGLE_BLIND', 'OPEN');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ReviewInvitationStatus" AS ENUM ('INVITED', 'ACCEPTED', 'DECLINED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "ManuscriptEventType" ADD VALUE IF NOT EXISTS 'REVIEW_INVITATION_ACCEPTED';
ALTER TYPE "ManuscriptEventType" ADD VALUE IF NOT EXISTS 'REVIEW_INVITATION_DECLINED';

ALTER TABLE "Venue"
  ADD COLUMN IF NOT EXISTS "reviewModel" "ReviewModel" NOT NULL DEFAULT 'DOUBLE_BLIND';

ALTER TABLE "ConferenceEdition"
  ADD COLUMN IF NOT EXISTS "maxSubmissionsPerAuthor" INTEGER;

ALTER TABLE "ReviewTask"
  ADD COLUMN IF NOT EXISTS "invitationStatus" "ReviewInvitationStatus" NOT NULL DEFAULT 'INVITED',
  ADD COLUMN IF NOT EXISTS "respondedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "declineReason" TEXT;

-- Existing completed review tasks represent accepted invitations.
UPDATE "ReviewTask"
SET "invitationStatus" = 'ACCEPTED',
    "respondedAt" = COALESCE("completedAt", "assignedAt")
WHERE "isCompleted" = true
  AND "invitationStatus" = 'INVITED';

CREATE INDEX IF NOT EXISTS "ReviewTask_reviewerId_invitationStatus_isCompleted_conflictDeclaredAt_idx"
  ON "ReviewTask"("reviewerId", "invitationStatus", "isCompleted", "conflictDeclaredAt");
