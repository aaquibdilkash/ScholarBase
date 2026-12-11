-- Batch 3: Mandatory ISSN/NIScPR bibliographic metadata on Venue and EditorialBoardMember.

ALTER TABLE "Venue"
  ADD COLUMN IF NOT EXISTS "publisherLocation" TEXT,
  ADD COLUMN IF NOT EXISTS "country" TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS "language" TEXT DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS "subjectArea" TEXT,
  ADD COLUMN IF NOT EXISTS "medium" TEXT DEFAULT 'Online',
  ADD COLUMN IF NOT EXISTS "startYear" INTEGER;

ALTER TABLE "EditorialBoardMember"
  ADD COLUMN IF NOT EXISTS "country" TEXT;
