-- Close remaining OJS / scholarly publishing parity gaps:
-- usage counters, author proof sign-off, review reminders, special issue windows,
-- Crossref prefix, custom venue email sign-off, and editorial/production log events.

ALTER TYPE "ManuscriptEventType" ADD VALUE IF NOT EXISTS 'EDITORIAL_NOTE';
ALTER TYPE "ManuscriptEventType" ADD VALUE IF NOT EXISTS 'PRODUCTION_UPLOADED';
ALTER TYPE "ManuscriptEventType" ADD VALUE IF NOT EXISTS 'PROOF_APPROVED';

ALTER TABLE "Venue"
  ADD COLUMN IF NOT EXISTS "emailSignature" TEXT;

ALTER TABLE "JournalIssue"
  ADD COLUMN IF NOT EXISTS "guestEditors" TEXT,
  ADD COLUMN IF NOT EXISTS "cfpOpenAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "submissionDeadline" TIMESTAMP(3);

ALTER TABLE "Manuscript"
  ADD COLUMN IF NOT EXISTS "viewCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "downloadCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "proofApprovedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "proofApprovedById" TEXT;

ALTER TABLE "ReviewTask"
  ADD COLUMN IF NOT EXISTS "lastReminderAt" TIMESTAMP(3);
